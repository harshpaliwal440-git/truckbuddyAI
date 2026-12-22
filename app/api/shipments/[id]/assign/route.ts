import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { assignTruckAndDriver } from '@/src/db/marketplace.ts';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthedRole(req, ['transporter']);
  if ('response' in auth) return auth.response;

  const { id } = await context.params;
  let body: { truckId?: unknown; driverUid?: unknown };
  try {
    body = (await req.json()) as { truckId?: unknown; driverUid?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const truckId = typeof body.truckId === 'string' ? body.truckId.trim() : '';
  const driverUid = typeof body.driverUid === 'string' ? body.driverUid.trim() : '';
  if (!truckId || !driverUid) {
    return NextResponse.json(
      { error: 'Please select both a registered truck and a driver.' },
      { status: 400 }
    );
  }

  try {
    const shipment = await assignTruckAndDriver({
      shipmentId: id,
      transporterUid: auth.ctx.uid,
      transporterName: auth.ctx.companyName || auth.ctx.displayName,
      truckId,
      driverUid,
    });
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}
