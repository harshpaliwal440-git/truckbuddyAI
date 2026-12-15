import { NextResponse } from 'next/server';
import { verifyBearerRequest } from '@/src/lib/auth-server.ts';
import {
  updateUserLanguage,
  isSupabaseConfigError,
} from '@/src/db/users.ts';

export async function PATCH(req: Request) {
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

  const lang = (body as { language?: unknown })?.language;
  if (lang !== 'en' && lang !== 'hi') {
    return NextResponse.json(
      { error: 'Language must be en or hi.' },
      { status: 400 }
    );
  }

  try {
    const user = await updateUserLanguage(decoded.uid, lang);
    return NextResponse.json({ user });
  } catch (error: unknown) {
    if (isSupabaseConfigError(error)) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('PATCH /api/user/language error:', error);
    return NextResponse.json(
      { error: 'Unable to save language preference.' },
      { status: 500 }
    );
  }
}
