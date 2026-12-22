import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import {
  createTruck,
  listTransporterTrucks,
  updateTruckStatus,
} from '@/src/db/marketplace.ts';
import type { TruckStatus } from '@/lib/logistics-engine.ts';

export async function GET(req: Request) {
  const auth = await requireAuthedRole(req, ['transporter']);
  if ('response' in auth) return auth.response;

  try {
    const trucks = await listTransporterTrucks(auth.ctx.uid);
    return NextResponse.json({ trucks });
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

  const registrationNumber =
    typeof body.registrationNumber === 'string'
      ? body.registrationNumber.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
      : '';
  const truckType = typeof body.truckType === 'string' ? body.truckType.trim() : '';
  const currentCity =
    typeof body.currentCity === 'string' ? body.currentCity.trim() : '';
  const capacityTons = Number(body.capacityTons);
  const mileageKmPerLitre =
    body.mileageKmPerLitre !== undefined ? Number(body.mileageKmPerLitre) : 3.8;

  if (registrationNumber.length < 6 || registrationNumber.length > 20) {
    return NextResponse.json(
      { error: 'Please enter a valid vehicle registration number (e.g., MP09HH8821).' },
      { status: 400 }
    );
  }
  if (truckType.length < 2) {
    return NextResponse.json({ error: 'Please select a truck type.' }, { status: 400 });
  }
  if (!Number.isFinite(capacityTons) || capacityTons < 1 || capacityTons > 100) {
    return NextResponse.json(
      { error: 'Truck capacity must be between 1 and 100 tons.' },
      { status: 400 }
    );
  }
  if (currentCity.length < 2) {
    return NextResponse.json(
      { error: 'Please enter the truck base/current city.' },
      { status: 400 }
    );
  }

  try {
    const truck = await createTruck(auth.ctx.uid, {
      registrationNumber,
      truckType,
      capacityTons,
      currentCity,
      mileageKmPerLitre:
        Number.isFinite(mileageKmPerLitre) && mileageKmPerLitre >= 1 && mileageKmPerLitre <= 20
          ? mileageKmPerLitre
          : 3.8,
    });
    return NextResponse.json({ truck }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAuthedRole(req, ['transporter']);
  if ('response' in auth) return auth.response;

  let body: { truckId?: unknown; status?: unknown; currentCity?: unknown };
  try {
    body = (await req.json()) as {
      truckId?: unknown;
      status?: unknown;
      currentCity?: unknown;
    };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const truckId = typeof body.truckId === 'string' ? body.truckId : '';
  const status = typeof body.status === 'string' ? (body.status as TruckStatus) : null;
  if (
    !truckId ||
    !status ||
    !['AVAILABLE', 'ASSIGNED', 'IN_TRANSIT', 'MAINTENANCE'].includes(status)
  ) {
    return NextResponse.json(
      { error: 'Invalid truck ID or status.' },
      { status: 400 }
    );
  }

  try {
    const truck = await updateTruckStatus(
      auth.ctx.uid,
      truckId,
      status,
      typeof body.currentCity === 'string' ? body.currentCity : undefined
    );
    return NextResponse.json({ truck });
  } catch (err) {
    return handleApiError(err);
  }
}
