import { NextResponse } from 'next/server';
import { verifyBearerRequest } from '@/src/lib/auth-server.ts';
import {
  saveDriverOnboarding,
  saveTransporterOnboarding,
  saveShipperOnboarding,
  getOrCreateUser,
  isSupabaseConfigError,
  isRoleLockedError,
} from '@/src/db/users.ts';
import {
  isValidIndianPhone,
  sanitizeIndianPhone,
  isValidGstin,
  sanitizeGstin,
  sanitizeAlphaNumDash,
  sanitizeLettersOnly,
  sanitizeCompanyText,
  sanitizeCorridorText,
} from '@/lib/validators.ts';

function cleanStr(val: unknown, maxLen = 120): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parseStrictPhone(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  if (/[a-zA-Z]/.test(val)) return null;
  const digits = sanitizeIndianPhone(val);
  return isValidIndianPhone(digits) ? `+91${digits}` : null;
}

function parseStrictInt(val: unknown, min: number, max: number): number | null {
  const raw =
    typeof val === 'number'
      ? String(val)
      : typeof val === 'string'
      ? val.trim()
      : '';
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < min || num > max) return null;
  return num;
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
      const fullName = sanitizeLettersOnly(cleanStr(payload.fullName, 100), 100).trim();
      const phone = parseStrictPhone(payload.phone);
      const licenseNumber = sanitizeAlphaNumDash(cleanStr(payload.licenseNumber, 25), 25);
      const licenseType = cleanStr(payload.licenseType, 60);
      const vehicleNumber = sanitizeAlphaNumDash(cleanStr(payload.vehicleNumber, 15), 15);
      const homeCity = sanitizeLettersOnly(cleanStr(payload.homeCity, 60), 60).trim();
      const emergencyContact = parseStrictPhone(payload.emergencyContact);
      const experienceYears = parseStrictInt(payload.experienceYears, 0, 60);

      if (!fullName || fullName.length < 2) {
        return NextResponse.json(
          { error: 'Please enter a valid full name (letters only).' },
          { status: 400 }
        );
      }
      if (!phone) {
        return NextResponse.json(
          { error: 'Mobile number must be exactly 10 digits (starting with 6-9).' },
          { status: 400 }
        );
      }
      if (!emergencyContact) {
        return NextResponse.json(
          { error: 'Emergency contact must be exactly 10 digits (starting with 6-9).' },
          { status: 400 }
        );
      }
      if (experienceYears === null) {
        return NextResponse.json(
          { error: 'Experience years must be a whole number between 0 and 60.' },
          { status: 400 }
        );
      }
      if (!licenseNumber || licenseNumber.length < 8) {
        return NextResponse.json(
          { error: 'Please enter a valid Driving License number (8-25 chars).' },
          { status: 400 }
        );
      }
      if (!vehicleNumber || vehicleNumber.length < 6) {
        return NextResponse.json(
          { error: 'Please enter a valid Vehicle Number (e.g. MH-04-DK-4821).' },
          { status: 400 }
        );
      }
      if (!licenseType || !homeCity) {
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
      const ownerName = sanitizeLettersOnly(cleanStr(payload.ownerName, 100), 100).trim();
      const companyName = sanitizeCompanyText(cleanStr(payload.companyName, 120), 120).trim();
      const phone = parseStrictPhone(payload.phone);
      const gstin = sanitizeGstin(cleanStr(payload.gstin, 15));
      const permitNumber = sanitizeAlphaNumDash(cleanStr(payload.permitNumber, 25), 25);
      const operatingCorridor = sanitizeCorridorText(cleanStr(payload.operatingCorridor, 100), 100).trim();
      const baseCity = sanitizeLettersOnly(cleanStr(payload.baseCity, 60), 60).trim();
      const fleetSize = parseStrictInt(payload.fleetSize, 1, 5000);

      if (!ownerName || ownerName.length < 2) {
        return NextResponse.json(
          { error: 'Please enter a valid owner name (letters only).' },
          { status: 400 }
        );
      }
      if (!companyName || !operatingCorridor || !baseCity) {
        return NextResponse.json(
          { error: 'Please complete all required transporter registration fields.' },
          { status: 400 }
        );
      }
      if (!phone) {
        return NextResponse.json(
          { error: 'Business phone must be exactly 10 digits (starting with 6-9).' },
          { status: 400 }
        );
      }
      if (fleetSize === null) {
        return NextResponse.json(
          { error: 'Fleet size must be a whole number between 1 and 5000.' },
          { status: 400 }
        );
      }
      if (!isValidGstin(gstin)) {
        return NextResponse.json(
          { error: 'GSTIN must be a valid 15-character code (e.g. 27AABCS1429B1Z5).' },
          { status: 400 }
        );
      }
      if (!permitNumber || permitNumber.length < 5) {
        return NextResponse.json(
          { error: 'Please enter a valid permit number (5-25 chars).' },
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
      const fullName = sanitizeLettersOnly(cleanStr(payload.fullName, 100), 100).trim();
      const companyName = sanitizeCompanyText(cleanStr(payload.companyName, 120), 120).trim();
      const phone = parseStrictPhone(payload.phone);
      const gstinRaw = cleanStr(payload.gstin, 15);
      const gstin = gstinRaw ? sanitizeGstin(gstinRaw) : '';
      const cargoCategory = cleanStr(payload.cargoCategory, 80);
      const dispatchCity = sanitizeLettersOnly(cleanStr(payload.dispatchCity, 60), 60).trim();

      if (!fullName || fullName.length < 2) {
        return NextResponse.json(
          { error: 'Please enter a valid contact name (letters only).' },
          { status: 400 }
        );
      }
      if (!companyName || !cargoCategory || !dispatchCity) {
        return NextResponse.json(
          { error: 'Please complete all required shipper registration fields.' },
          { status: 400 }
        );
      }
      if (!phone) {
        return NextResponse.json(
          { error: 'Business phone must be exactly 10 digits (starting with 6-9).' },
          { status: 400 }
        );
      }
      if (gstin && !isValidGstin(gstin)) {
        return NextResponse.json(
          { error: 'GSTIN must be a valid 15-character code (e.g. 27AABCC4491E1Z2).' },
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
    if (isRoleLockedError(error)) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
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
