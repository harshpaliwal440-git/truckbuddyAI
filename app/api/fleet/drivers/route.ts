import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import {
  createTransporterDriverAccount,
  listTransporterDrivers,
} from '@/src/db/marketplace.ts';
import { isValidEmail, isValidIndianPhone } from '@/lib/validators.ts';

export async function GET(req: Request) {
  const auth = await requireAuthedRole(req, ['transporter']);
  if ('response' in auth) return auth.response;

  try {
    const drivers = await listTransporterDrivers(auth.ctx.uid);
    return NextResponse.json({ drivers });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireAuthedRole(req, ['transporter']);
  if ('response' in auth) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const licenseNumber =
    typeof body.licenseNumber === 'string'
      ? body.licenseNumber.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
      : '';
  const homeCity = typeof body.homeCity === 'string' ? body.homeCity.trim() : '';
  const experienceYears =
    body.experienceYears !== undefined ? Number(body.experienceYears) : 1;

  if (fullName.length < 2) {
    return NextResponse.json(
      { error: 'Please enter the driver full name.' },
      { status: 400 }
    );
  }
  if (!isValidIndianPhone(phone)) {
    return NextResponse.json(
      { error: 'Driver mobile number must be exactly 10 digits (starting with 6-9).' },
      { status: 400 }
    );
  }
  if (email && !isValidEmail(email)) {
    return NextResponse.json(
      { error: 'Please enter a valid driver email address.' },
      { status: 400 }
    );
  }
  if (password.length < 6 || password.length > 128) {
    return NextResponse.json(
      { error: 'Driver login password must be at least 6 characters.' },
      { status: 400 }
    );
  }
  if (licenseNumber.length < 6) {
    return NextResponse.json(
      { error: 'Please enter a valid driving license number.' },
      { status: 400 }
    );
  }

  try {
    const driver = await createTransporterDriverAccount(auth.ctx.uid, {
      fullName,
      phone,
      email,
      password,
      licenseNumber,
      experienceYears:
        Number.isFinite(experienceYears) && experienceYears >= 0 && experienceYears <= 60
          ? Math.round(experienceYears)
          : 1,
      homeCity,
    });
    return NextResponse.json({ driver }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
