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

export interface AdminIdentity {
  id: number;
  email: string;
  fullName: string;
  role: string;
}

export type AdminSession =
  | { status: 'anonymous' }
  | { status: 'unavailable'; reason: 'auth-config' | 'database' }
  | { status: 'ok'; admin: AdminIdentity };

export async function getAdminSession(): Promise<AdminSession> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return { status: 'anonymous' };

  try {
    const admin = await getAdminFromToken(token);
    return { status: 'ok', admin };
  } catch (error) {
    const status =
      typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
    if (status === 401) return { status: 'anonymous' };
    if (status === 503) return { status: 'unavailable', reason: 'auth-config' };
    console.error('Admin session check failed', {
      code: typeof error === 'object' && error !== null && 'code' in error ? error.code : 'Error',
    });
    return { status: 'unavailable', reason: 'database' };
  }
}
