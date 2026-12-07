import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRole } from '@adhritverse/types';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { UserModel } from './user.model';

export async function ensureDefaultAdmin(): Promise<void> {
  const count = await UserModel.countDocuments();
  if (count === 0) {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      logger.warn('No users found and ADMIN_EMAIL/ADMIN_PASSWORD not set; skipping admin seed');
      return;
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await UserModel.create({
      email,
      passwordHash,
      name: 'Adhritverse Admin',
      role: UserRole.ADMIN,
      tenantId: 'adhritverse-default',
    });
    logger.info({ email }, 'Seeded initial admin user from environment configuration');
  }
}

export async function loginUser(email: string, password: string) {
  const user = await UserModel.findOne({ email: email.toLowerCase(), isActive: true });
  if (!user) return null;

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return null;

  user.lastLoginAt = new Date();
  await user.save();

  const token = jwt.sign(
    {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    },
    env.JWT_SECRET,
    { expiresIn: '24h' }
  );

  return {
    token,
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
    },
  };
}
