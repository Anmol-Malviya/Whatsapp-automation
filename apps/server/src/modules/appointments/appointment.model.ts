import mongoose, { Schema, Document } from 'mongoose';

export type BookingSessionState =
  | 'IDLE'
  | 'COLLECTING_PURPOSE'
  | 'COLLECTING_MEETING_TYPE'
  | 'COLLECTING_DATE'
  | 'SELECTING_SLOT'
  | 'COLLECTING_CUSTOMER_DETAILS'
  | 'AWAITING_CONFIRMATION'
  | 'BOOKED'
  | 'RESCHEDULING'
  | 'CANCELLING'
  | 'EXPIRED';

export type AppointmentStatus =
  | 'PENDING_APPROVAL'
  | 'CONFIRMED'
  | 'RESCHEDULED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'NO_SHOW'
  | 'REJECTED';

export type MeetingMode = 'ONLINE' | 'OFFICE' | 'PHONE';

export interface IAppointmentType extends Document {
  tenantId: string;
  name: string;
  description: string;
  durationMinutes: number;
  isActive: boolean;
  approvalRequired: boolean;
}

const AppointmentTypeSchema = new Schema<IAppointmentType>(
  {
    tenantId: { type: String, default: 'adhritverse-default', index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    durationMinutes: { type: Number, default: 30 },
    isActive: { type: Boolean, default: true },
    approvalRequired: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export interface IStaff extends Document {
  tenantId: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  isActive: boolean;
  holidays: string[];
}

const StaffSchema = new Schema<IStaff>(
  {
    tenantId: { type: String, default: 'adhritverse-default', index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String },
    role: { type: String, default: 'Consultant' },
    isActive: { type: Boolean, default: true },
    holidays: { type: [String], default: [] },
  },
  { timestamps: true }
);

export interface IAppointmentSettings extends Document {
  tenantId: string;
  timezone: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  minAdvanceMinutes: number;
  maxFutureDays: number;
  maxDailyAppointments: number;
  approvalMode: 'INSTANT' | 'ADMIN_APPROVAL';
  workingHours: Record<string, { enabled: boolean; start: string; end: string }>;
  holidays: string[];
}

const AppointmentSettingsSchema = new Schema<IAppointmentSettings>(
  {
    tenantId: { type: String, default: 'adhritverse-default', unique: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    slotDurationMinutes: { type: Number, default: 30 },
    bufferMinutes: { type: Number, default: 15 },
    minAdvanceMinutes: { type: Number, default: 60 },
    maxFutureDays: { type: Number, default: 30 },
    maxDailyAppointments: { type: Number, default: 12 },
    approvalMode: { type: String, enum: ['INSTANT', 'ADMIN_APPROVAL'], default: 'INSTANT' },
    workingHours: {
      type: Schema.Types.Mixed,
      default: {
        monday: { enabled: true, start: '10:00', end: '18:00' },
        tuesday: { enabled: true, start: '10:00', end: '18:00' },
        wednesday: { enabled: true, start: '10:00', end: '18:00' },
        thursday: { enabled: true, start: '10:00', end: '18:00' },
        friday: { enabled: true, start: '10:00', end: '18:00' },
        saturday: { enabled: true, start: '10:00', end: '14:00' },
        sunday: { enabled: false, start: '10:00', end: '14:00' },
      },
    },
    holidays: { type: [String], default: [] },
  },
  { timestamps: true }
);

export interface IBookingSession extends Document {
  tenantId: string;
  conversationId: string;
  customerPhone: string;
  customerName?: string;
  state: BookingSessionState;
  purpose?: string;
  meetingMode?: MeetingMode;
  preferredDate?: string;
  selectedSlotStart?: Date;
  selectedSlotEnd?: Date;
  reservationId?: string;
  targetBookingId?: string;
  expiresAt: Date;
}

const BookingSessionSchema = new Schema<IBookingSession>(
  {
    tenantId: { type: String, default: 'adhritverse-default', index: true },
    conversationId: { type: String, required: true, unique: true },
    customerPhone: { type: String, required: true, index: true },
    customerName: { type: String },
    state: { type: String, default: 'IDLE' },
    purpose: { type: String },
    meetingMode: { type: String, enum: ['ONLINE', 'OFFICE', 'PHONE'] },
    preferredDate: { type: String },
    selectedSlotStart: { type: Date },
    selectedSlotEnd: { type: Date },
    reservationId: { type: String },
    targetBookingId: { type: String },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 30 * 60 * 1000) },
  },
  { timestamps: true }
);

export interface ISlotReservation extends Document {
  tenantId: string;
  bookingSessionId: string;
  staffId?: string;
  startAt: Date;
  endAt: Date;
  status: 'ACTIVE' | 'CONSUMED' | 'EXPIRED' | 'RELEASED';
  idempotencyKey: string;
  expiresAt: Date;
}

const SlotReservationSchema = new Schema<ISlotReservation>(
  {
    tenantId: { type: String, default: 'adhritverse-default', index: true },
    bookingSessionId: { type: String, required: true, index: true },
    staffId: { type: String },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['ACTIVE', 'CONSUMED', 'EXPIRED', 'RELEASED'],
      default: 'ACTIVE',
      index: true,
    },
    idempotencyKey: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

export interface IAppointment extends Document {
  tenantId: string;
  bookingId: string;
  conversationId?: string;
  leadId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  meetingPurpose: string;
  appointmentTypeName: string;
  meetingMode: MeetingMode;
  scheduledStartAt: Date;
  scheduledEndAt: Date;
  timezone: string;
  status: AppointmentStatus;
  assignedStaffId?: string;
  meetingLink?: string;
  notes?: string;
  cancellationReason?: string;
  rescheduleCount: number;
  confirmedAt?: Date;
  cancelledAt?: Date;
}

const AppointmentSchema = new Schema<IAppointment>(
  {
    tenantId: { type: String, default: 'adhritverse-default', index: true },
    bookingId: { type: String, required: true, unique: true, index: true },
    conversationId: { type: String, index: true },
    leadId: { type: String },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true, index: true },
    customerEmail: { type: String },
    meetingPurpose: { type: String, required: true },
    appointmentTypeName: { type: String, default: 'General Consultation' },
    meetingMode: { type: String, enum: ['ONLINE', 'OFFICE', 'PHONE'], default: 'ONLINE' },
    scheduledStartAt: { type: Date, required: true, index: true },
    scheduledEndAt: { type: Date, required: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    status: { type: String, default: 'CONFIRMED', index: true },
    assignedStaffId: { type: String },
    meetingLink: { type: String },
    notes: { type: String },
    cancellationReason: { type: String },
    rescheduleCount: { type: Number, default: 0 },
    confirmedAt: { type: Date },
    cancelledAt: { type: Date },
  },
  { timestamps: true }
);

export interface IAppointmentAudit extends Document {
  appointmentId: string;
  bookingId: string;
  eventType: string;
  actorType: 'CUSTOMER' | 'ADMIN' | 'SYSTEM';
  previousState?: string;
  newState?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const AppointmentAuditSchema = new Schema<IAppointmentAudit>(
  {
    appointmentId: { type: String, required: true, index: true },
    bookingId: { type: String, required: true },
    eventType: { type: String, required: true },
    actorType: { type: String, enum: ['CUSTOMER', 'ADMIN', 'SYSTEM'], required: true },
    previousState: { type: String },
    newState: { type: String },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const AppointmentTypeModel = mongoose.model<IAppointmentType>(
  'AppointmentType',
  AppointmentTypeSchema,
  'appointment_types'
);
export const StaffModel = mongoose.model<IStaff>('Staff', StaffSchema, 'appointment_staff');
export const AppointmentSettingsModel = mongoose.model<IAppointmentSettings>(
  'AppointmentSettings',
  AppointmentSettingsSchema,
  'appointment_settings'
);
export const BookingSessionModel = mongoose.model<IBookingSession>(
  'BookingSession',
  BookingSessionSchema,
  'booking_sessions'
);
export const SlotReservationModel = mongoose.model<ISlotReservation>(
  'SlotReservation',
  SlotReservationSchema,
  'slot_reservations'
);
export const AppointmentModel = mongoose.model<IAppointment>(
  'Appointment',
  AppointmentSchema,
  'appointments'
);
export const AppointmentAuditModel = mongoose.model<IAppointmentAudit>(
  'AppointmentAudit',
  AppointmentAuditSchema,
  'appointment_audits'
);
