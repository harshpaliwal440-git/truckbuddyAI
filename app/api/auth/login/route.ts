import { NextResponse } from 'next/server';
import { issueCustomSessionToken } from '@/src/lib/auth-server.ts';
import {
  authenticateLocalUser,
  getUserWithProfile,
  isSupabaseConfigError,
  isAccountProviderMismatchError,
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

  const { method, identifier, password } = body as {
    method?: unknown;
    identifier?: unknown;
    password?: unknown;
  };

  if (method !== 'email' && method !== 'phone') {
    return NextResponse.json(
      { error: 'Login method must be email or phone.' },
      { status: 400 }
    );
  }

  if (
    typeof identifier !== 'string' ||
    !identifier.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    return NextResponse.json(
      {
        error:
          method === 'phone'
            ? 'Please enter your 10-digit mobile number and password.'
            : 'Please enter your Gmail/email and password.',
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

  try {
    const uid = await authenticateLocalUser({
      method,
      identifier,
      password,
    });

    if (!uid) {
      return NextResponse.json(
        {
          error:
            method === 'phone'
              ? 'Invalid mobile number or password.'
              : 'Invalid email or password.',
        },
        { status: 401 }
      );
    }

    const session = await getUserWithProfile(uid);
    if (!session) {
      return NextResponse.json(
        { error: 'User account not found.' },
        { status: 404 }
      );
    }

    const token = issueCustomSessionToken({
      uid: session.user.uid,
      provider: method,
      email: session.user.email || undefined,
      phone: session.user.phone || undefined,
      name: session.user.displayName || undefined,
    });

    return NextResponse.json({ token, session }, { status: 200 });
  } catch (error: unknown) {
    if (isAccountProviderMismatchError(error)) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (isSupabaseConfigError(error)) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('POST /api/auth/login error:', error);
    return NextResponse.json(
      { error: 'Unable to sign in. Please try again.' },
      { status: 500 }
    );
  }
}
