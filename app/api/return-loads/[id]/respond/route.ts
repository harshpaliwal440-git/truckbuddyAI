import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { respondToReturnLoadMatch } from '@/src/db/marketplace.ts';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthedRole(req, ['transporter']);
  if ('response' in auth) return auth.response;

  const { id } = await context.params;
  let decision: 'ACCEPT' | 'REJECT' | null = null;
  try {
    const body = (await req.json()) as { decision?: unknown };
    if (body?.decision === 'ACCEPT' || body?.decision === 'REJECT') {
      decision = body.decision;
    }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (!decision) {
    return NextResponse.json(
      { error: 'Decision must be ACCEPT or REJECT.' },
      { status: 400 }
    );
  }

  try {
    const result = await respondToReturnLoadMatch({
      matchId: id,
      transporterUid: auth.ctx.uid,
      transporterName: auth.ctx.companyName || auth.ctx.displayName,
      decision,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
