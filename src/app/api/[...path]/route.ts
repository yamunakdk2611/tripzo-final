import type { NextRequest } from 'next/server';

import { handleApiRequest } from '@/services/server/dispatch';

export const dynamic = 'force-dynamic';

export const GET = (request: NextRequest) => handleApiRequest(request);
export const POST = (request: NextRequest) => handleApiRequest(request);
export const PUT = (request: NextRequest) => handleApiRequest(request);
export const DELETE = (request: NextRequest) => handleApiRequest(request);
