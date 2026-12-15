import { NextResponse } from 'next/server';
import { verifyBearerRequest } from '@/src/lib/auth-server.ts';
import {
  getOrCreateUser,
  getUserWithProfile,
  isSupabaseConfigError,
} from '@/src/db/users.ts';

export async function GET(req: Request) {
  const decoded = await verifyBearerRequest(req);
  if (!decoded) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const email = decoded.email ?? '';
    const displayName =
      typeof decoded.name === 'string' ? decoded.name : '';
    const photoUrl =
      typeof decoded.picture === 'string' ? decoded.picture : null;

    await getOrCreateUser(
      decoded.uid,
      email,
      displayName,
      photoUrl,
      decoded.phone ?? null,
      decoded.provider
    );
    const data = await getUserWithProfile(decoded.uid);

    if (!data) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json(data);
  } catch (error: unknown) {
    if (isSupabaseConfigError(error)) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('GET /api/user/me error:', error);
    return NextResponse.json(
      { error: 'Unable to load user profile. Please try again.' },
      { status: 500 }
    );
  }
}
