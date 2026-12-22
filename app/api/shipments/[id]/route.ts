import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { getShipmentByIdAuthorized } from '@/src/db/marketplace.ts';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthedRole(req);
  if ('response' in auth) return auth.response;

  const { id } = await context.params;
  try {
    const shipment = await getShipmentByIdAuthorized(id, auth.ctx.uid, auth.ctx.role);
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}
