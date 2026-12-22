import { NextResponse } from 'next/server';
import { verifyBearerRequest } from '@/src/lib/auth-server.ts';
import {
  updateShipperMembership,
  isSupabaseConfigError,
  isRoleLockedError,
} from '@/src/db/users.ts';

const PLAN_RIDES: Record<'STANDARD' | 'PREMIUM' | 'GOLD', number> = {
  STANDARD: 5,
  PREMIUM: 999,
  GOLD: 999,
};

export async function POST(req: Request) {
  const decoded = await verifyBearerRequest(req);
  if (!decoded) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const payload = body as { plan?: unknown; ridesRemaining?: unknown };
  const plan = payload.plan;

  if (plan !== 'STANDARD' && plan !== 'PREMIUM' && plan !== 'GOLD') {
    return NextResponse.json(
      { error: 'Invalid membership plan.' },
      { status: 400 }
    );
  }

  const rides =
    typeof payload.ridesRemaining === 'number' && Number.isFinite(payload.ridesRemaining)
      ? Math.max(0, Math.round(payload.ridesRemaining))
      : PLAN_RIDES[plan];

  try {
    const updated = await updateShipperMembership(decoded.uid, plan, rides);
    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (isRoleLockedError(error)) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (isSupabaseConfigError(error)) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('POST /api/user/membership error:', error);
    return NextResponse.json(
      { error: 'Unable to update shipper membership.' },
      { status: 500 }
    );
  }
}
