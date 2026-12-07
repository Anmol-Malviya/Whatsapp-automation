import { Router } from 'express';
import { z } from 'zod';
import { UserRole } from '@adhritverse/types';
import { authenticate, authorize } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendError, sendSuccess } from '../../utils/apiResponse';

const updateAppointmentAllowlistSchema = z
  .object({
    notes: z.string().max(2000).optional(),
    meetingLink: z.string().url().optional().or(z.literal('')),
    assignedStaffId: z.string().optional(),
  })
  .strict();

const updateSettingsAllowlistSchema = z
  .object({
    timezone: z.string().min(1).optional(),
    slotDurationMinutes: z.number().int().min(5).max(240).optional(),
    bufferMinutes: z.number().int().min(0).max(120).optional(),
    minAdvanceMinutes: z.number().int().min(0).max(10080).optional(),
    maxFutureDays: z.number().int().min(1).max(365).optional(),
    maxDailyAppointments: z.number().int().min(1).max(200).optional(),
    approvalMode: z.enum(['INSTANT', 'ADMIN_APPROVAL']).optional(),
    workingHours: z.record(z.any()).optional(),
    holidays: z.array(z.string()).optional(),
  })
  .strict();
import {
  AppointmentAuditModel,
  AppointmentModel,
  AppointmentSettingsModel,
  AppointmentTypeModel,
  StaffModel,
} from './appointment.model';
import {
  cancelAppointment,
  createAppointment,
  rescheduleAppointment,
} from './appointment.service';
import {
  getAvailableSlotsForDate,
  getOrCreateAppointmentSettings,
} from './availability.service';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const { status, search } = req.query;
  const filter: Record<string, unknown> = { tenantId: req.user!.tenantId };
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { bookingId: { $regex: String(search), $options: 'i' } },
      { customerName: { $regex: String(search), $options: 'i' } },
      { customerPhone: { $regex: String(search), $options: 'i' } },
    ];
  }
  const appointments = await AppointmentModel.find(filter).sort({ scheduledStartAt: 1 });
  sendSuccess(res, appointments);
});

router.get('/availability', async (req, res) => {
  const date = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    sendError(res, 'VALIDATION_ERROR', 'date query param must be YYYY-MM-DD', 400);
    return;
  }
  const duration = req.query.duration ? Number(req.query.duration) : undefined;
  const slots = await getAvailableSlotsForDate(date, duration);
  sendSuccess(res, slots);
});

router.get('/settings', async (_req, res) => {
  const settings = await getOrCreateAppointmentSettings();
  sendSuccess(res, settings);
});

router.patch(
  '/settings',
  authorize(UserRole.ADMIN, UserRole.MANAGER),
  validateBody(updateSettingsAllowlistSchema),
  async (req, res) => {
    const settings = await AppointmentSettingsModel.findOneAndUpdate(
      { tenantId: req.user!.tenantId },
      { $set: req.body },
      { new: true, upsert: true }
    );
    sendSuccess(res, settings);
  }
);

router.get('/staff', async (_req, res) => {
  const staff = await StaffModel.find().sort({ createdAt: -1 });
  sendSuccess(res, staff);
});

router.post('/staff', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const member = await StaffModel.create(req.body);
  sendSuccess(res, member, 201);
});

router.delete('/staff/:id', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  await StaffModel.findByIdAndDelete(req.params.id);
  sendSuccess(res, { deleted: true });
});

router.get('/types', async (_req, res) => {
  const types = await AppointmentTypeModel.find().sort({ createdAt: -1 });
  sendSuccess(res, types);
});

router.post('/types', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const type = await AppointmentTypeModel.create(req.body);
  sendSuccess(res, type, 201);
});

router.delete('/types/:id', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  await AppointmentTypeModel.findByIdAndDelete(req.params.id);
  sendSuccess(res, { deleted: true });
});

router.post('/', async (req, res) => {
  try {
    const appt = await createAppointment({
      ...req.body,
      scheduledStartAt: new Date(req.body.scheduledStartAt),
      scheduledEndAt: new Date(req.body.scheduledEndAt),
    });
    sendSuccess(res, appt, 201);
  } catch (err: any) {
    sendError(res, 'BOOKING_FAILED', err.message, 400);
  }
});

router.post('/:id/approve', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const appt = await AppointmentModel.findByIdAndUpdate(
    req.params.id,
    { $set: { status: 'CONFIRMED', confirmedAt: new Date() } },
    { new: true }
  );
  if (!appt) {
    sendError(res, 'NOT_FOUND', 'Appointment not found', 404);
    return;
  }
  await AppointmentAuditModel.create({
    appointmentId: appt._id.toString(),
    bookingId: appt.bookingId,
    eventType: 'BOOKING_APPROVED',
    actorType: 'ADMIN',
    newState: 'CONFIRMED',
  });
  sendSuccess(res, appt);
});

router.post('/:id/cancel', async (req, res) => {
  try {
    const appt = await cancelAppointment(String(req.params.id), req.body.reason, 'ADMIN');
    sendSuccess(res, appt);
  } catch (err: any) {
    sendError(res, 'CANCEL_FAILED', err.message, 400);
  }
});

router.post('/:id/reschedule', async (req, res) => {
  try {
    const appt = await rescheduleAppointment(
      String(req.params.id),
      new Date(req.body.scheduledStartAt),
      new Date(req.body.scheduledEndAt),
      'ADMIN'
    );
    sendSuccess(res, appt);
  } catch (err: any) {
    sendError(res, 'RESCHEDULE_FAILED', err.message, 400);
  }
});

router.patch(
  '/:id',
  authorize(UserRole.ADMIN, UserRole.MANAGER),
  validateBody(updateAppointmentAllowlistSchema),
  async (req, res) => {
    const appt = await AppointmentModel.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.user!.tenantId },
      { $set: req.body },
      { new: true }
    );
    if (!appt) {
      sendError(res, 'NOT_FOUND', 'Appointment not found', 404);
      return;
    }
    sendSuccess(res, appt);
  }
);

export const appointmentRouter = router;
