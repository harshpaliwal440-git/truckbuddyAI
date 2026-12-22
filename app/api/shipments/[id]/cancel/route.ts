import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { cancelShipmentByShipper } from '@/src/db/marketplace.ts';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthedRole(req, ['shipper']);
  if ('response' in auth) return auth.response;

  const { id } = await context.params;
  let reason = '';
  try {
    const body = (await req.json()) as { reason?: unknown };
    if (typeof body?.reason === 'string') reason = body.reason;
  } catch {
    // Optional body
  }

  try {
    const shipment = await cancelShipmentByShipper(
      id,
      auth.ctx.uid,
      auth.ctx.companyName || auth.ctx.displayName,
      reason
    );
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}
