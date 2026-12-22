import { NextResponse } from 'next/server';
import { verifyBearerRequest } from '@/src/lib/auth-server.ts';
import {
  setUserRole,
  isSupabaseConfigError,
  isRoleLockedError,
  type AppRole,
} from '@/src/db/users.ts';

const VALID_ROLES = new Set<AppRole>(['driver', 'transporter', 'shipper']);

export async function POST(req: Request) {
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

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { role, preferredLanguage } = body as {
    role?: unknown;
    preferredLanguage?: unknown;
  };

  if (role === null) {
    return NextResponse.json(
      { error: 'Role switching is disabled. Your account role is permanently locked.' },
      { status: 403 }
    );
  }

  if (typeof role !== 'string' || !VALID_ROLES.has(role as AppRole)) {
    return NextResponse.json(
      { error: 'Role must be driver, transporter, or shipper.' },
      { status: 400 }
    );
  }

  const lang =
    preferredLanguage === 'en' || preferredLanguage === 'hi'
      ? preferredLanguage
      : undefined;

  try {
    const updated = await setUserRole(decoded.uid, role as AppRole, lang);
    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (isRoleLockedError(error)) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (isSupabaseConfigError(error)) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('POST /api/user/role error:', error);
    return NextResponse.json(
      { error: 'Unable to update role. Please try again.' },
      { status: 500 }
    );
  }
}
