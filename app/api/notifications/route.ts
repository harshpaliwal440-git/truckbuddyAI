import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { listNotifications } from '@/src/db/marketplace.ts';

export async function GET(req: Request) {
  const auth = await requireAuthedRole(req);
  if ('response' in auth) return auth.response;

  try {
    const result = await listNotifications(auth.ctx.uid);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
