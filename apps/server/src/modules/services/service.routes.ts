import { Router } from 'express';
import { createServiceSchema } from '@adhritverse/shared';
import { UserRole } from '@adhritverse/types';
import { authenticate, authorize } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { ServiceModel } from './service.model';

const router = Router();
router.use(authenticate);

router.get('/', async (_req, res) => {
  const services = await ServiceModel.find().sort({ createdAt: -1 });
  sendSuccess(res, services);
});

router.post(
  '/',
  authorize(UserRole.ADMIN, UserRole.MANAGER),
  validateBody(createServiceSchema),
  async (req, res) => {
    const service = await ServiceModel.create(req.body);
    sendSuccess(res, service, 201);
  }
);

router.patch('/:id', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const service = await ServiceModel.findByIdAndUpdate(
    req.params.id,
    { $set: req.body },
    { new: true }
  );
  if (!service) {
    sendError(res, 'NOT_FOUND', 'Service not found', 404);
    return;
  }
  sendSuccess(res, service);
});

router.delete('/:id', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const deleted = await ServiceModel.findByIdAndDelete(req.params.id);
  if (!deleted) {
    sendError(res, 'NOT_FOUND', 'Service not found', 404);
    return;
  }
  sendSuccess(res, { deleted: true });
});

export const serviceRouter = router;
