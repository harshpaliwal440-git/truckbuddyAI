import { NextResponse } from 'next/server';
import { verifyBearerRequest } from '@/src/lib/auth-server.ts';
import {
  saveDriverOnboarding,
  saveTransporterOnboarding,
  saveShipperOnboarding,
  getOrCreateUser,
  isSupabaseConfigError,
} from '@/src/db/users.ts';

function cleanStr(val: unknown, maxLen = 120): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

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

  const payload = body as Record<string, unknown>;
  const role = payload.role;

  try {
    await getOrCreateUser(
      decoded.uid,
      decoded.email ?? '',
      typeof decoded.name === 'string' ? decoded.name : '',
      typeof decoded.picture === 'string' ? decoded.picture : null,
      decoded.phone ?? null,
      decoded.provider
    );

    if (role === 'driver') {
      const fullName = cleanStr(payload.fullName, 100);
      const phone = cleanStr(payload.phone, 20);
      const licenseNumber = cleanStr(payload.licenseNumber, 40).toUpperCase();
      const licenseType = cleanStr(payload.licenseType, 60);
      const vehicleNumber = cleanStr(payload.vehicleNumber, 30).toUpperCase();
      const homeCity = cleanStr(payload.homeCity, 60);
      const emergencyContact = cleanStr(payload.emergencyContact, 20);
      const experienceYearsRaw = Number(payload.experienceYears);
      const experienceYears = Number.isFinite(experienceYearsRaw)
        ? Math.max(0, Math.min(60, Math.round(experienceYearsRaw)))
        : 1;

      if (
        !fullName ||
        !phone ||
        !licenseNumber ||
        !licenseType ||
        !vehicleNumber ||
        !homeCity ||
        !emergencyContact
      ) {
        return NextResponse.json(
          { error: 'Please complete all required driver registration fields.' },
          { status: 400 }
        );
      }

      const updated = await saveDriverOnboarding(decoded.uid, {
        fullName,
        phone,
        licenseNumber,
        licenseType,
        experienceYears,
        vehicleNumber,
        homeCity,
        emergencyContact,
      });
      return NextResponse.json(updated);
    }

    if (role === 'transporter') {
      const ownerName = cleanStr(payload.ownerName, 100);
      const companyName = cleanStr(payload.companyName, 120);
      const phone = cleanStr(payload.phone, 20);
      const gstin = cleanStr(payload.gstin, 30).toUpperCase();
      const permitNumber = cleanStr(payload.permitNumber, 40).toUpperCase();
      const operatingCorridor = cleanStr(payload.operatingCorridor, 100);
      const baseCity = cleanStr(payload.baseCity, 60);
      const fleetSizeRaw = Number(payload.fleetSize);
      const fleetSize = Number.isFinite(fleetSizeRaw)
        ? Math.max(1, Math.min(5000, Math.round(fleetSizeRaw)))
        : 1;

      if (
        !ownerName ||
        !companyName ||
        !phone ||
        !gstin ||
        !permitNumber ||
        !operatingCorridor ||
        !baseCity
      ) {
        return NextResponse.json(
          { error: 'Please complete all required transporter registration fields.' },
          { status: 400 }
        );
      }

      const updated = await saveTransporterOnboarding(decoded.uid, {
        ownerName,
        companyName,
        phone,
        fleetSize,
        gstin,
        permitNumber,
        operatingCorridor,
        baseCity,
      });
      return NextResponse.json(updated);
    }

    if (role === 'shipper') {
      const fullName = cleanStr(payload.fullName, 100);
      const companyName = cleanStr(payload.companyName, 120);
      const phone = cleanStr(payload.phone, 20);
      const gstin = cleanStr(payload.gstin, 30).toUpperCase();
      const cargoCategory = cleanStr(payload.cargoCategory, 80);
      const dispatchCity = cleanStr(payload.dispatchCity, 60);

      if (!fullName || !companyName || !phone || !cargoCategory || !dispatchCity) {
        return NextResponse.json(
          { error: 'Please complete all required shipper registration fields.' },
          { status: 400 }
        );
      }

      const updated = await saveShipperOnboarding(decoded.uid, {
        fullName,
        companyName,
        phone,
        gstin,
        cargoCategory,
        dispatchCity,
      });
      return NextResponse.json(updated);
    }

    return NextResponse.json(
      { error: 'Invalid role specified. Must be driver, transporter, or shipper.' },
      { status: 400 }
    );
  } catch (error: unknown) {
    if (isSupabaseConfigError(error)) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('POST /api/user/onboarding error:', error);
    return NextResponse.json(
      { error: 'Unable to save registration information. Please try again.' },
      { status: 500 }
    );
  }
}
