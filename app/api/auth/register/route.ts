import { NextResponse } from 'next/server';
import { issueCustomSessionToken } from '@/src/lib/auth-server.ts';
import {
  getUserWithProfile,
  registerLocalUser,
  isSupabaseConfigError,
  normalizePhoneNumber,
  normalizeEmailAddress,
} from '@/src/db/users.ts';

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { method, identifier, password, displayName } = body as {
    method?: unknown;
    identifier?: unknown;
    password?: unknown;
    displayName?: unknown;
  };

  if (method !== 'email' && method !== 'phone') {
    return NextResponse.json(
      { error: 'Login method must be email or phone.' },
      { status: 400 }
    );
  }

  if (typeof identifier !== 'string' || !identifier.trim()) {
    return NextResponse.json(
      {
        error:
          method === 'phone'
            ? 'Please enter your 10-digit mobile number.'
            : 'Please enter your Gmail or email address.',
      },
      { status: 400 }
    );
  }

  if (method === 'phone' && !normalizePhoneNumber(identifier)) {
    return NextResponse.json(
      { error: 'Mobile number must be exactly 10 digits (starting with 6-9, numbers only).' },
      { status: 400 }
    );
  }

  if (method === 'email' && !normalizeEmailAddress(identifier)) {
    return NextResponse.json(
      { error: 'Please enter a valid Gmail or email address.' },
      { status: 400 }
    );
  }

  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return NextResponse.json(
      { error: 'Password must be between 6 and 128 characters.' },
      { status: 400 }
    );
  }

  try {
    const result = await registerLocalUser({
      method,
      identifier,
      password,
      displayName: typeof displayName === 'string' ? displayName : '',
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.message },
        { status: result.code === 'CONFLICT' ? 409 : 400 }
      );
    }

    const session = await getUserWithProfile(result.uid);
    if (!session) {
      return NextResponse.json(
        { error: 'Unable to load newly created account.' },
        { status: 500 }
      );
    }

    const token = issueCustomSessionToken({
      uid: session.user.uid,
      provider: method,
      email: session.user.email || undefined,
      phone: session.user.phone || undefined,
      name: session.user.displayName || undefined,
    });

    return NextResponse.json({ token, session }, { status: 201 });
  } catch (error: unknown) {
    if (isSupabaseConfigError(error)) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('POST /api/auth/register error:', error);
    return NextResponse.json(
      { error: 'Unable to create account. Please try again.' },
      { status: 500 }
    );
  }
}
