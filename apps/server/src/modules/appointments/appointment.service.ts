import crypto from 'crypto';
import { Server as SocketIOServer } from 'socket.io';
import { LeadStatus } from '@adhritverse/types';
import { LeadModel } from '../crm/crm.model';
import {
  AppointmentAuditModel,
  AppointmentModel,
  AppointmentStatus,
  MeetingMode,
  SlotReservationModel,
} from './appointment.model';
import { getOrCreateAppointmentSettings, reserveSlot } from './availability.service';

let ioInstance: SocketIOServer | null = null;
export function setAppointmentSocketIO(io: SocketIOServer): void {
  ioInstance = io;
}

function generateBookingId(): string {
  return `AV-APT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function createAppointment(params: {
  conversationId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  meetingPurpose: string;
  appointmentTypeName?: string;
  meetingMode?: MeetingMode;
  scheduledStartAt: Date;
  scheduledEndAt: Date;
  reservationId?: string;
  notes?: string;
}) {
  const settings = await getOrCreateAppointmentSettings();

  // Double-booking guard
  const overlap = await AppointmentModel.findOne({
    status: { $in: ['CONFIRMED', 'PENDING_APPROVAL', 'RESCHEDULED'] },
    scheduledStartAt: { $lt: params.scheduledEndAt },
    scheduledEndAt: { $gt: params.scheduledStartAt },
  });
  if (overlap) {
    throw new Error('SLOT_UNAVAILABLE');
  }

  if (params.reservationId) {
    await SlotReservationModel.findByIdAndUpdate(params.reservationId, {
      $set: { status: 'CONSUMED' },
    });
  }

  const status: AppointmentStatus =
    settings.approvalMode === 'ADMIN_APPROVAL' ? 'PENDING_APPROVAL' : 'CONFIRMED';

  // Link or create CRM lead
  const lead = await LeadModel.findOneAndUpdate(
    { whatsappNumber: params.customerPhone },
    {
      $set: {
        customerName: params.customerName,
        requiredService: params.meetingPurpose,
        conversationId: params.conversationId,
        status: LeadStatus.QUALIFIED,
      },
    },
    { upsert: true, new: true }
  );

  const appt = await AppointmentModel.create({
    bookingId: generateBookingId(),
    conversationId: params.conversationId,
    leadId: lead?._id.toString(),
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    customerEmail: params.customerEmail,
    meetingPurpose: params.meetingPurpose,
    appointmentTypeName: params.appointmentTypeName || 'General Consultation',
    meetingMode: params.meetingMode || 'ONLINE',
    scheduledStartAt: params.scheduledStartAt,
    scheduledEndAt: params.scheduledEndAt,
    timezone: settings.timezone,
    status,
    notes: params.notes,
    confirmedAt: status === 'CONFIRMED' ? new Date() : undefined,
  });

  await AppointmentAuditModel.create({
    appointmentId: appt._id.toString(),
    bookingId: appt.bookingId,
    eventType: 'BOOKING_CREATED',
    actorType: 'CUSTOMER',
    newState: status,
  });

  ioInstance
    ?.to(`tenant:${appt.tenantId}`)
    .emit(
      status === 'PENDING_APPROVAL' ? 'appointment:approval-required' : 'appointment:created',
      appt
    );

  return appt;
}

export async function cancelAppointment(
  idOrBookingId: string,
  reason?: string,
  actorType: 'CUSTOMER' | 'ADMIN' = 'ADMIN'
) {
  const appt = await AppointmentModel.findOne({
    $or: [{ _id: idOrBookingId.match(/^[0-9a-fA-F]{24}$/) ? idOrBookingId : undefined }, { bookingId: idOrBookingId }],
  });
  if (!appt) throw new Error('NOT_FOUND');

  const prev = appt.status;
  appt.status = 'CANCELLED';
  appt.cancellationReason = reason;
  appt.cancelledAt = new Date();
  await appt.save();

  await AppointmentAuditModel.create({
    appointmentId: appt._id.toString(),
    bookingId: appt.bookingId,
    eventType: 'BOOKING_CANCELLED',
    actorType,
    previousState: prev,
    newState: 'CANCELLED',
    metadata: { reason },
  });

  ioInstance?.to(`tenant:${appt.tenantId}`).emit('appointment:cancelled', appt);
  return appt;
}

export async function rescheduleAppointment(
  idOrBookingId: string,
  newStartAt: Date,
  newEndAt: Date,
  actorType: 'CUSTOMER' | 'ADMIN' = 'ADMIN'
) {
  const appt = await AppointmentModel.findOne({
    $or: [{ _id: idOrBookingId.match(/^[0-9a-fA-F]{24}$/) ? idOrBookingId : undefined }, { bookingId: idOrBookingId }],
  });
  if (!appt) throw new Error('NOT_FOUND');

  // Secure new slot first before releasing old slot
  const res = await reserveSlot({
    bookingSessionId: `reschedule-${appt._id.toString()}`,
    startAt: newStartAt,
    endAt: newEndAt,
    idempotencyKey: `reschedule-${appt._id.toString()}-${newStartAt.toISOString()}`,
  });

  const prev = appt.status;
  appt.scheduledStartAt = newStartAt;
  appt.scheduledEndAt = newEndAt;
  appt.status = 'RESCHEDULED';
  appt.rescheduleCount += 1;
  await appt.save();

  res.status = 'CONSUMED';
  await res.save();

  await AppointmentAuditModel.create({
    appointmentId: appt._id.toString(),
    bookingId: appt.bookingId,
    eventType: 'BOOKING_RESCHEDULED',
    actorType,
    previousState: prev,
    newState: 'RESCHEDULED',
    metadata: { newStartAt, newEndAt },
  });

  ioInstance?.to(`tenant:${appt.tenantId}`).emit('appointment:rescheduled', appt);
  return appt;
}
