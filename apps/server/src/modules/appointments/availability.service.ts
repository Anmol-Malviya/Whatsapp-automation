import crypto from 'crypto';
import {
  AppointmentModel,
  AppointmentSettingsModel,
  SlotReservationModel,
} from './appointment.model';

export interface AvailableSlot {
  startAt: Date;
  endAt: Date;
  label: string;
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export async function getOrCreateAppointmentSettings(tenantId = 'adhritverse-default') {
  let settings = await AppointmentSettingsModel.findOne({ tenantId });
  if (!settings) {
    settings = await AppointmentSettingsModel.create({ tenantId });
  }
  return settings;
}

export async function getAvailableSlotsForDate(
  dateStr: string,
  durationMinutes?: number
): Promise<AvailableSlot[]> {
  const settings = await getOrCreateAppointmentSettings();
  if (settings.holidays.includes(dateStr)) {
    return [];
  }

  // Parse YYYY-MM-DD in Asia/Kolkata (+05:30)
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return [];

  const dayAnchor = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  const dayName = DAY_NAMES[dayAnchor.getUTCDay()];
  const dayConfig = settings.workingHours?.[dayName];
  if (!dayConfig || !dayConfig.enabled) {
    return [];
  }

  const [startH, startM] = dayConfig.start.split(':').map(Number);
  const [endH, endM] = dayConfig.end.split(':').map(Number);

  // Convert IST (+05:30) to UTC
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const windowStartUtc = new Date(Date.UTC(y, m - 1, d, startH, startM, 0) - istOffsetMs);
  const windowEndUtc = new Date(Date.UTC(y, m - 1, d, endH, endM, 0) - istOffsetMs);

  const slotDuration = durationMinutes || settings.slotDurationMinutes;
  const stepMs = (slotDuration + settings.bufferMinutes) * 60 * 1000;
  const durationMs = slotDuration * 60 * 1000;
  const minAdvanceCutoff = new Date(Date.now() + settings.minAdvanceMinutes * 60 * 1000);

  // Check daily appointment limit
  const existingAppointments = await AppointmentModel.find({
    scheduledStartAt: { $gte: windowStartUtc, $lt: windowEndUtc },
    status: { $in: ['CONFIRMED', 'PENDING_APPROVAL', 'RESCHEDULED'] },
  });

  if (existingAppointments.length >= settings.maxDailyAppointments) {
    return [];
  }

  // Clean expired reservations
  await SlotReservationModel.updateMany(
    { status: 'ACTIVE', expiresAt: { $lte: new Date() } },
    { $set: { status: 'EXPIRED' } }
  );

  const activeReservations = await SlotReservationModel.find({
    status: 'ACTIVE',
    startAt: { $lt: windowEndUtc },
    endAt: { $gt: windowStartUtc },
  });

  const slots: AvailableSlot[] = [];
  for (let t = windowStartUtc.getTime(); t + durationMs <= windowEndUtc.getTime(); t += stepMs) {
    const slotStart = new Date(t);
    const slotEnd = new Date(t + durationMs);

    if (slotStart < minAdvanceCutoff) continue;

    const overlapsAppt = existingAppointments.some(
      (a) => a.scheduledStartAt < slotEnd && a.scheduledEndAt > slotStart
    );
    if (overlapsAppt) continue;

    const overlapsRes = activeReservations.some(
      (r) => r.startAt < slotEnd && r.endAt > slotStart
    );
    if (overlapsRes) continue;

    const label = slotStart.toLocaleTimeString('en-IN', {
      timeZone: settings.timezone || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    slots.push({ startAt: slotStart, endAt: slotEnd, label });
  }

  return slots;
}

export async function reserveSlot(params: {
  bookingSessionId: string;
  startAt: Date;
  endAt: Date;
  idempotencyKey: string;
}) {
  const existingKey = await SlotReservationModel.findOne({
    idempotencyKey: params.idempotencyKey,
  });
  if (existingKey) return existingKey;

  // Check overlap with confirmed/pending appointments
  const overlappingAppt = await AppointmentModel.findOne({
    status: { $in: ['CONFIRMED', 'PENDING_APPROVAL', 'RESCHEDULED'] },
    scheduledStartAt: { $lt: params.endAt },
    scheduledEndAt: { $gt: params.startAt },
  });
  if (overlappingAppt) {
    throw new Error('SLOT_UNAVAILABLE');
  }

  // Check overlap with active reservations
  const overlappingRes = await SlotReservationModel.findOne({
    status: 'ACTIVE',
    expiresAt: { $gt: new Date() },
    startAt: { $lt: params.endAt },
    endAt: { $gt: params.startAt },
  });
  if (overlappingRes) {
    throw new Error('SLOT_RESERVED');
  }

  return SlotReservationModel.create({
    bookingSessionId: params.bookingSessionId,
    startAt: params.startAt,
    endAt: params.endAt,
    idempotencyKey: params.idempotencyKey || crypto.randomUUID(),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });
}
