import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { transitionShipmentStatus } from '@/src/db/marketplace.ts';
import type { ShipmentStatus } from '@/lib/logistics-engine.ts';

const ALLOWED_DRIVER_STATUSES: ShipmentStatus[] = [
  'DRIVER_ACCEPTED',
  'AT_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
];

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthedRole(req, ['driver']);
  if ('response' in auth) return auth.response;

  const { id } = await context.params;
  let body: { status?: unknown; note?: unknown; deliveryProofNote?: unknown };
  try {
    body = (await req.json()) as {
      status?: unknown;
      note?: unknown;
      deliveryProofNote?: unknown;
    };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const targetStatus =
    typeof body.status === 'string' ? (body.status as ShipmentStatus) : null;
  if (!targetStatus || !ALLOWED_DRIVER_STATUSES.includes(targetStatus)) {
    return NextResponse.json(
      { error: 'Invalid driver status transition.' },
      { status: 400 }
    );
  }

  try {
    const result = await transitionShipmentStatus({
      shipmentId: id,
      targetStatus,
      callerUid: auth.ctx.uid,
      callerRole: auth.ctx.role,
      callerName: auth.ctx.displayName,
      note: typeof body.note === 'string' ? body.note : undefined,
      deliveryProofNote:
        typeof body.deliveryProofNote === 'string'
          ? body.deliveryProofNote
          : undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
