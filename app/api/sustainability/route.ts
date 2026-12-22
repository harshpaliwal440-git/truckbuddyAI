import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { getSustainabilityMetrics } from '@/src/db/marketplace.ts';

export async function GET(req: Request) {
  const auth = await requireAuthedRole(req);
  if ('response' in auth) return auth.response;

  try {
    const sustainability = await getSustainabilityMetrics(auth.ctx.uid, auth.ctx.role);
    return NextResponse.json({ sustainability });
  } catch (err) {
    return handleApiError(err);
  }
}
