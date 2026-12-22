import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { markNotificationsRead } from '@/src/db/marketplace.ts';

export async function POST(req: Request) {
  const auth = await requireAuthedRole(req);
  if ('response' in auth) return auth.response;

  let notificationId: string | undefined;
  try {
    const body = (await req.json()) as { notificationId?: unknown };
    if (typeof body?.notificationId === 'string' && body.notificationId.trim()) {
      notificationId = body.notificationId.trim();
    }
  } catch {
    // Mark all read when body is empty
  }

  try {
    await markNotificationsRead(auth.ctx.uid, notificationId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
