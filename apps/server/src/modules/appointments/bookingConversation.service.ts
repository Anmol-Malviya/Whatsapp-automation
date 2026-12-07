import { AppointmentModel, BookingSessionModel, MeetingMode } from './appointment.model';
import { cancelAppointment, createAppointment } from './appointment.service';
import { getAvailableSlotsForDate, reserveSlot } from './availability.service';

const BOOKING_TRIGGER =
  /(appointment|book\s*(a\s*)?meeting|schedule\s*(a\s*)?meeting|meeting\s*book|reschedule|cancel\s*(my\s*)?appointment|booking\s*status)/i;

function parseDateInput(text: string): string | null {
  const lower = text.toLowerCase().trim();
  const isoMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const now = new Date();
  if (/\b(today|aaj)\b/.test(lower)) {
    return now.toISOString().slice(0, 10);
  }
  if (/\b(tomorrow|kal)\b/.test(lower)) {
    const tom = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    return tom.toISOString().slice(0, 10);
  }
  return null;
}

export async function tryHandleAppointmentConversation(params: {
  conversationId: string;
  customerPhone: string;
  customerName?: string;
  message: string;
}): Promise<string | null> {
  const text = params.message.trim();
  let session = await BookingSessionModel.findOne({ conversationId: params.conversationId });

  const hasActiveSession =
    session &&
    session.state !== 'IDLE' &&
    session.state !== 'BOOKED' &&
    session.state !== 'EXPIRED' &&
    session.expiresAt > new Date();

  if (!hasActiveSession && !BOOKING_TRIGGER.test(text)) {
    return null;
  }

  // Handle booking status check
  if (/booking\s*status|appointment\s*status/i.test(text)) {
    const latest = await AppointmentModel.findOne({ customerPhone: params.customerPhone }).sort({
      createdAt: -1,
    });
    if (!latest) {
      return 'Aapke number par abhi koi appointment record nahi mila. Kya aap naya appointment book karna chahenge?';
    }
    const when = latest.scheduledStartAt.toLocaleString('en-IN', { timeZone: latest.timezone });
    return `Aapki latest appointment details:\nBooking ID: *${latest.bookingId}*\nPurpose: ${latest.meetingPurpose}\nMode: ${latest.meetingMode}\nDate & Time: ${when}\nStatus: *${latest.status}*`;
  }

  // Handle cancellation request
  if (/cancel\s*(my\s*)?appointment/i.test(text)) {
    const latest = await AppointmentModel.findOne({
      customerPhone: params.customerPhone,
      status: { $in: ['CONFIRMED', 'PENDING_APPROVAL', 'RESCHEDULED'] },
    }).sort({ createdAt: -1 });
    if (!latest) {
      return 'Aapke number par koi active appointment nahi mili.';
    }
    await cancelAppointment(latest.bookingId, 'Cancelled via WhatsApp by customer', 'CUSTOMER');
    if (session) {
      session.state = 'IDLE';
      await session.save();
    }
    return `Aapki appointment *${latest.bookingId}* cancel kar di gayi hai. Agar aapko dubara schedule karni ho toh batayein.`;
  }

  if (!session || !hasActiveSession) {
    session = await BookingSessionModel.findOneAndUpdate(
      { conversationId: params.conversationId },
      {
        $set: {
          customerPhone: params.customerPhone,
          customerName: params.customerName,
          state: 'COLLECTING_PURPOSE',
          purpose: undefined,
          meetingMode: undefined,
          preferredDate: undefined,
          selectedSlotStart: undefined,
          selectedSlotEnd: undefined,
          reservationId: undefined,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      },
      { upsert: true, new: true }
    );
    return 'Sure! Adhritverse Technologies mein appointment book karne ke liye batayein, aap kis purpose ke liye meeting schedule karna chahte hain? (e.g. Website Development, AI Automation, Mobile App)';
  }

  session.expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  if (session.state === 'COLLECTING_PURPOSE') {
    session.purpose = text;
    session.state = 'COLLECTING_MEETING_TYPE';
    await session.save();
    return 'Great! Aap kaunsa meeting mode prefer karenge — *Online*, *Office*, ya *Phone*?';
  }

  if (session.state === 'COLLECTING_MEETING_TYPE') {
    let mode: MeetingMode = 'ONLINE';
    if (/office/i.test(text)) mode = 'OFFICE';
    else if (/phone|call/i.test(text)) mode = 'PHONE';
    session.meetingMode = mode;
    session.state = 'COLLECTING_DATE';
    await session.save();
    return 'Sure. Aap kis date ko meeting schedule karna chahenge? (e.g., *today*, *tomorrow*, ya *YYYY-MM-DD*)';
  }

  if (session.state === 'COLLECTING_DATE') {
    const parsedDate = parseDateInput(text);
    if (!parsedDate) {
      return 'Kripya valid date batayein (jaise *tomorrow* ya *2026-12-10*).';
    }
    const slots = await getAvailableSlotsForDate(parsedDate);
    if (slots.length === 0) {
      return `${parsedDate} ke liye koi slot available nahi hai. Kripya koi aur date batayein.`;
    }
    session.preferredDate = parsedDate;
    session.state = 'SELECTING_SLOT';
    await session.save();

    const list = slots
      .slice(0, 6)
      .map((s, i) => `${i + 1}. ${s.label}`)
      .join('\n');
    return `${parsedDate} ke liye ye slots available hain:\n\n${list}\n\nKripya slot number (1-${Math.min(6, slots.length)}) reply karein.`;
  }

  if (session.state === 'SELECTING_SLOT') {
    const idx = parseInt(text, 10) - 1;
    const slots = await getAvailableSlotsForDate(session.preferredDate!);
    const chosen = slots[idx];
    if (!chosen) {
      return `Kripya 1 se ${Math.min(6, slots.length)} ke beech valid slot number reply karein.`;
    }

    try {
      const reservation = await reserveSlot({
        bookingSessionId: session._id.toString(),
        startAt: chosen.startAt,
        endAt: chosen.endAt,
        idempotencyKey: `${session._id.toString()}-${chosen.startAt.toISOString()}`,
      });
      session.selectedSlotStart = chosen.startAt;
      session.selectedSlotEnd = chosen.endAt;
      session.reservationId = reservation._id.toString();
      session.state = session.customerName ? 'AWAITING_CONFIRMATION' : 'COLLECTING_CUSTOMER_DETAILS';
      await session.save();

      if (session.state === 'COLLECTING_CUSTOMER_DETAILS') {
        return 'Perfect! Booking complete karne ke liye apna *full name* batayein.';
      }
      return `Please review your appointment:\n\nPurpose: ${session.purpose}\nMode: ${session.meetingMode}\nDate: ${session.preferredDate}\nTime: ${chosen.label}\nName: ${session.customerName}\n\nConfirm karne ke liye *Yes* reply karein.`;
    } catch {
      return 'Yeh slot abhi reserve ho chuka hai. Kripya koi aur slot number chunein.';
    }
  }

  if (session.state === 'COLLECTING_CUSTOMER_DETAILS') {
    session.customerName = text;
    session.state = 'AWAITING_CONFIRMATION';
    await session.save();
    const label = session.selectedSlotStart?.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    return `Please review your appointment:\n\nPurpose: ${session.purpose}\nMode: ${session.meetingMode}\nDate: ${session.preferredDate}\nTime: ${label}\nName: ${session.customerName}\n\nConfirm karne ke liye *Yes* reply karein.`;
  }

  if (session.state === 'AWAITING_CONFIRMATION') {
    if (!/^(yes|haan|ha|confirm|ok|sure)/i.test(text)) {
      session.state = 'IDLE';
      await session.save();
      return 'Booking cancel kar di gayi hai. Jab bhi aapko schedule karni ho, humein message karein.';
    }

    try {
      const appt = await createAppointment({
        conversationId: params.conversationId,
        customerName: session.customerName || 'Customer',
        customerPhone: params.customerPhone,
        meetingPurpose: session.purpose || 'General Consultation',
        meetingMode: session.meetingMode || 'ONLINE',
        scheduledStartAt: session.selectedSlotStart!,
        scheduledEndAt: session.selectedSlotEnd!,
        reservationId: session.reservationId,
      });

      session.state = 'BOOKED';
      await session.save();

      const label = appt.scheduledStartAt.toLocaleTimeString('en-IN', {
        timeZone: appt.timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });

      return `Your appointment has been ${appt.status === 'PENDING_APPROVAL' ? 'submitted for approval' : 'successfully confirmed'}!\n\nBooking ID: *${appt.bookingId}*\nDate: ${session.preferredDate}\nTime: ${label}\nMode: ${appt.meetingMode}\n\nThank you for choosing Adhritverse Technologies!`;
    } catch {
      session.state = 'COLLECTING_DATE';
      await session.save();
      return 'Sorry, yeh slot abhi unavailable ho gaya hai. Kripya koi aur date batayein.';
    }
  }

  return null;
}
