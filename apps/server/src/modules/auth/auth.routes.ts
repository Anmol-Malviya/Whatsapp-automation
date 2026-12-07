import { Router } from 'express';
import { loginSchema } from '@adhritverse/shared';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { loginUser } from './auth.service';
import { UserModel } from './user.model';

const router = Router();

router.post('/login', validateBody(loginSchema), async (req, res) => {
  const result = await loginUser(req.body.email, req.body.password);
  if (!result) {
    sendError(res, 'INVALID_CREDENTIALS', 'Invalid email or password', 401);
    return;
  }
  sendSuccess(res, result);
});

router.post('/logout', authenticate, (_req, res) => {
  sendSuccess(res, { loggedOut: true });
});

router.get('/me', authenticate, async (req, res) => {
  const user = await UserModel.findById(req.user!.userId).select('-passwordHash');
  if (!user) {
    sendError(res, 'NOT_FOUND', 'User not found', 404);
    return;
  }
  sendSuccess(res, user);
});

export const authRouter = router;
