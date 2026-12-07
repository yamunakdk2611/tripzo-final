import 'server-only';

import User from '@/services/server/models/User.js';
import HttpError from '@/services/server/utils/HttpError.js';
import {
  createAdminToken,
  createSessionToken,
  verifyAdminToken,
} from '@/services/server/utils/adminToken.js';

export { createAdminToken, createSessionToken, verifyAdminToken };

export async function getAdminFromToken(token: string) {
  const { sub } = verifyAdminToken(token);
  const user = await User.findById(sub);

  if (!user || user.accountStatus !== 'active') {
    throw new HttpError(401, 'This account is unavailable.');
  }
  if (user.role !== 'admin') {
    throw new HttpError(401, 'Administrator access is required.');
  }

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  };
}
