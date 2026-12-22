import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import {
  listReturnLoadMatchesForTransporter,
  getSustainabilityMetrics,
} from '@/src/db/marketplace.ts';

export async function GET(req: Request) {
  const auth = await requireAuthedRole(req, ['transporter']);
  if ('response' in auth) return auth.response;

  try {
    const [matches, sustainability] = await Promise.all([
      listReturnLoadMatchesForTransporter(auth.ctx.uid),
      getSustainabilityMetrics(auth.ctx.uid, auth.ctx.role),
    ]);
    return NextResponse.json({ matches, sustainability });
  } catch (err) {
    return handleApiError(err);
  }
}
