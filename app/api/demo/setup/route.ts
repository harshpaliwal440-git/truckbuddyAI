import { NextResponse } from 'next/server';
import { ensureDemoAccounts } from '@/src/db/marketplace.ts';
import { handleApiError } from '@/src/lib/api-auth.ts';

export async function POST() {
  try {
    const result = await ensureDemoAccounts();
    return NextResponse.json({
      ok: true,
      ...result,
      message:
        'Demo accounts ready in Supabase. Sign in with any role email or mobile number and the evaluation password.',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
