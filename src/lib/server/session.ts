import { cookies } from 'next/headers';

import { getAdminFromToken } from '@/lib/auth';

export const ADMIN_COOKIE = 'tripzo_admin';
export const CUSTOMER_COOKIE = 'tripzo_customer';

/** The API issues 8-hour tokens, so the cookie expires with them. */
const SESSION_SECONDS = 60 * 60 * 8;

interface CookieOptions {
  httpOnly: boolean;
  sameSite: 'lax';
  secure: boolean;
  path: '/';
  maxAge: number;
}

export function sessionCookieOptions(maxAge = SESSION_SECONDS): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}

export type AdminSession =
  | { status: 'anonymous' }
  | { status: 'unreachable' }
  | { status: 'ok'; admin: unknown };

export async function getAdminSession(): Promise<AdminSession> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return { status: 'anonymous' };

  try {
    const admin = await getAdminFromToken(token);
    return { status: 'ok', admin };
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      error.status === 401
    ) {
      return { status: 'anonymous' };
    }
    return { status: 'unreachable' };
  }
}
