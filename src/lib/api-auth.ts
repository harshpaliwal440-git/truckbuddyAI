import { NextResponse } from 'next/server';
import { verifyBearerRequest } from './auth-server.ts';
import { getUserWithProfile, isSupabaseConfigError, type AppRole } from '../db/users.ts';
import { isMarketplaceError } from '../db/marketplace.ts';

export interface AuthedContext {
  uid: string;
  role: AppRole;
  displayName: string;
  companyName: string;
  phone: string;
  email: string;
}

export async function requireAuthedRole(
  req: Request,
  allowedRoles?: AppRole[]
): Promise<{ ctx: AuthedContext } | { response: NextResponse }> {
  const caller = await verifyBearerRequest(req);
  if (!caller) {
    return {
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }

  try {
    const bundle = await getUserWithProfile(caller.uid);
    if (!bundle || !bundle.user.role) {
      return {
        response: NextResponse.json(
          { error: 'Please complete account role setup before accessing the marketplace.' },
          { status: 403 }
        ),
      };
    }

    const role = bundle.user.role;
    if (allowedRoles && !allowedRoles.includes(role)) {
      return {
        response: NextResponse.json(
          { error: `This action requires one of the following roles: ${allowedRoles.join(', ')}.` },
          { status: 403 }
        ),
      };
    }

    const companyName =
      bundle.shipperProfile?.companyName ||
      bundle.transporterProfile?.companyName ||
      bundle.user.displayName ||
      '';
    const phone =
      bundle.shipperProfile?.phone ||
      bundle.transporterProfile?.phone ||
      bundle.driverProfile?.phone ||
      bundle.user.phone ||
      '';

    return {
      ctx: {
        uid: bundle.user.uid,
        role,
        displayName: bundle.user.displayName || companyName || bundle.user.email || 'User',
        companyName,
        phone,
        email: bundle.user.email || '',
      },
    };
  } catch (err) {
    return { response: handleApiError(err) };
  }
}

export function handleApiError(err: unknown): NextResponse {
  if (isSupabaseConfigError(err)) {
    return NextResponse.json({ error: err.message, code: 'SCHEMA_OR_CONFIG' }, { status: 503 });
  }
  if (isMarketplaceError(err)) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error('[api] unexpected error:', err);
  return NextResponse.json(
    { error: err instanceof Error ? err.message : 'Unexpected server error.' },
    { status: 500 }
  );
}
