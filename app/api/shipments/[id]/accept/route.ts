import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import {
  acceptShipmentByTransporter,
  rejectShipmentByTransporter,
} from '@/src/db/marketplace.ts';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthedRole(req, ['transporter']);
  if ('response' in auth) return auth.response;

  const { id } = await context.params;
  let action = 'ACCEPT';
  try {
    const body = (await req.json()) as { action?: unknown };
    if (body?.action === 'REJECT') action = 'REJECT';
  } catch {
    // Default ACCEPT
  }

  try {
    if (action === 'REJECT') {
      await rejectShipmentByTransporter(id, auth.ctx.uid);
      return NextResponse.json({ ok: true, action: 'REJECT' });
    }

    const shipment = await acceptShipmentByTransporter({
      shipmentId: id,
      transporterUid: auth.ctx.uid,
      transporterName: auth.ctx.companyName || auth.ctx.displayName,
    });
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}
