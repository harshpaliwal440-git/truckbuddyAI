import { NextResponse } from 'next/server';
import { requireAuthedRole, handleApiError } from '@/src/lib/api-auth.ts';
import { createShipment, listShipmentsForRole } from '@/src/db/marketplace.ts';
import { isValidIndianPhone } from '@/lib/validators.ts';

export async function GET(req: Request) {
  const auth = await requireAuthedRole(req);
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const parseNum = (k: string): number | undefined => {
    const v = url.searchParams.get(k);
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };

  try {
    const shipments = await listShipmentsForRole(auth.ctx.uid, auth.ctx.role, {
      origin: url.searchParams.get('origin') || undefined,
      destination: url.searchParams.get('destination') || undefined,
      truckType: url.searchParams.get('truckType') || undefined,
      minWeight: parseNum('minWeight'),
      maxWeight: parseNum('maxWeight'),
      minBudget: parseNum('minBudget'),
      maxBudget: parseNum('maxBudget'),
      status: url.searchParams.get('status') || undefined,
    });
    return NextResponse.json({ shipments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireAuthedRole(req, ['shipper']);
  if ('response' in auth) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const pickupCity = typeof body.pickupCity === 'string' ? body.pickupCity.trim() : '';
  const destinationCity =
    typeof body.destinationCity === 'string' ? body.destinationCity.trim() : '';
  const pickupAddress =
    typeof body.pickupAddress === 'string' ? body.pickupAddress.trim() : '';
  const destinationAddress =
    typeof body.destinationAddress === 'string' ? body.destinationAddress.trim() : '';
  const goodsType = typeof body.goodsType === 'string' ? body.goodsType.trim() : '';
  const truckType = typeof body.truckType === 'string' ? body.truckType.trim() : '';
  const pickupDate = typeof body.pickupDate === 'string' ? body.pickupDate.trim() : '';
  const instructions =
    typeof body.instructions === 'string' ? body.instructions.trim() : '';
  const weightTons = Number(body.weightTons);
  const budgetInr = Number(body.budgetInr);
  const shipperCompany =
    typeof body.shipperCompany === 'string' && body.shipperCompany.trim()
      ? body.shipperCompany.trim()
      : auth.ctx.companyName || auth.ctx.displayName;
  const shipperPhone =
    typeof body.shipperPhone === 'string' && isValidIndianPhone(body.shipperPhone)
      ? body.shipperPhone.trim()
      : auth.ctx.phone;

  if (pickupCity.length < 2 || destinationCity.length < 2) {
    return NextResponse.json(
      { error: 'Please enter valid pickup and destination cities.' },
      { status: 400 }
    );
  }
  if (pickupCity.toLowerCase() === destinationCity.toLowerCase()) {
    return NextResponse.json(
      { error: 'Pickup city and destination city must be different.' },
      { status: 400 }
    );
  }
  if (goodsType.length < 2 || truckType.length < 2) {
    return NextResponse.json(
      { error: 'Please select goods type and truck type.' },
      { status: 400 }
    );
  }
  if (!Number.isFinite(weightTons) || weightTons <= 0 || weightTons > 100) {
    return NextResponse.json(
      { error: 'Weight must be between 0.5 and 100 tons.' },
      { status: 400 }
    );
  }
  if (!Number.isFinite(budgetInr) || budgetInr < 500 || budgetInr > 5000000) {
    return NextResponse.json(
      { error: 'Budget must be between ₹500 and ₹50,00,000.' },
      { status: 400 }
    );
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) {
    return NextResponse.json(
      { error: 'Please select a valid pickup date (YYYY-MM-DD).' },
      { status: 400 }
    );
  }

  try {
    const result = await createShipment({
      shipperUid: auth.ctx.uid,
      shipperName: auth.ctx.displayName,
      shipperCompany,
      shipperPhone,
      pickupCity,
      pickupAddress,
      destinationCity,
      destinationAddress,
      goodsType,
      weightTons,
      truckType,
      budgetInr,
      pickupDate,
      instructions,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
