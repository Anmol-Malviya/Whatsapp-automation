import { Router } from 'express';
import { createLeadSchema } from '@adhritverse/shared';
import { UserRole } from '@adhritverse/types';
import { authenticate, authorize } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { LeadModel } from './crm.model';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const { status, search } = req.query;
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { customerName: { $regex: String(search), $options: 'i' } },
      { whatsappNumber: { $regex: String(search), $options: 'i' } },
      { requiredService: { $regex: String(search), $options: 'i' } },
    ];
  }
  const leads = await LeadModel.find(filter).sort({ updatedAt: -1 });
  sendSuccess(res, leads);
});

router.post('/', validateBody(createLeadSchema), async (req, res) => {
  const existing = await LeadModel.findOne({ whatsappNumber: req.body.whatsappNumber });
  if (existing) {
    Object.assign(existing, req.body);
    await existing.save();
    sendSuccess(res, existing);
    return;
  }
  const lead = await LeadModel.create(req.body);
  sendSuccess(res, lead, 201);
});

router.get('/:id', async (req, res) => {
  const lead = await LeadModel.findById(req.params.id);
  if (!lead) {
    sendError(res, 'NOT_FOUND', 'Lead not found', 404);
    return;
  }
  sendSuccess(res, lead);
});

router.patch('/:id', async (req, res) => {
  const lead = await LeadModel.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
  if (!lead) {
    sendError(res, 'NOT_FOUND', 'Lead not found', 404);
    return;
  }
  sendSuccess(res, lead);
});

router.delete('/:id', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const deleted = await LeadModel.findByIdAndDelete(req.params.id);
  if (!deleted) {
    sendError(res, 'NOT_FOUND', 'Lead not found', 404);
    return;
  }
  sendSuccess(res, { deleted: true });
});

export const crmRouter = router;
