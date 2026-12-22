import crypto from 'node:crypto';
import {
  getSupabaseAdmin,
  isSupabaseConfigError,
  SupabaseConfigError,
} from '../lib/supabase-admin.ts';
import { hashPassword } from '../lib/auth-server.ts';
import {
  calculateShipmentEta,
  calculateSustainabilityForReturnLeg,
  canCancelShipment,
  generateShipmentCode,
  isValidStatusTransition,
  scoreReturnLoadCompatibility,
  SUSTAINABILITY_ASSUMPTIONS,
  type ShipmentStatus,
  type TruckStatus,
  type DriverStatus,
} from '../../lib/logistics-engine.ts';
import type {
  MarketplaceDriver,
  MarketplaceNotification,
  MarketplaceShipment,
  MarketplaceTruck,
  ReturnLoadMatchRecord,
  ShipmentStatusEvent,
  SustainabilitySummary,
} from '../../lib/marketplace-types.ts';
import type { AppRole } from './users.ts';

export class MarketplaceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'MarketplaceError';
    this.status = status;
  }
}

export function isMarketplaceError(err: unknown): err is MarketplaceError {
  return err instanceof MarketplaceError;
}

function handleDbError(context: string, err: unknown): never {
  if (isSupabaseConfigError(err) || isMarketplaceError(err)) throw err;
  if (err && typeof err === 'object') {
    const e = err as { code?: unknown; message?: unknown };
    const code = typeof e.code === 'string' ? e.code : '';
    const msg = typeof e.message === 'string' ? e.message : '';
    if (
      code === 'PGRST205' ||
      code === '42P01' ||
      msg.includes('schema cache') ||
      (msg.includes('relation') && msg.includes('does not exist'))
    ) {
      throw new SupabaseConfigError(
        'Marketplace Supabase tables are not created yet. Please run supabase/truckbuddy_full_schema.sql in your Supabase SQL Editor.'
      );
    }
    if (code === '23505') {
      throw new MarketplaceError(
        'Duplicate record or double-booking conflict. This truck/driver/registration is already assigned.',
        409
      );
    }
    if (code === '42501' || msg.toLowerCase().includes('permission denied')) {
      throw new SupabaseConfigError(
        'Supabase permission denied. Please run the GRANT statements at the bottom of supabase/truckbuddy_full_schema.sql.'
      );
    }
  }
  console.error(`[marketplace] ${context}:`, err);
  throw new MarketplaceError(`Database operation failed while ${context}.`, 500);
}

/* =========================== Row Mappers ================================== */

function mapTruck(row: Record<string, unknown>): MarketplaceTruck {
  return {
    id: String(row.id),
    transporterUid: String(row.transporter_uid),
    registrationNumber: String(row.registration_number),
    truckType: String(row.truck_type),
    capacityTons: Number(row.capacity_tons ?? 0),
    currentCity: String(row.current_city ?? ''),
    status: (String(row.status || 'AVAILABLE') as TruckStatus),
    mileageKmPerLitre: Number(row.mileage_km_per_litre ?? 3.8),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDriver(row: Record<string, unknown>): MarketplaceDriver {
  return {
    id: String(row.id),
    transporterUid: String(row.transporter_uid),
    driverUid: String(row.driver_uid),
    fullName: String(row.full_name),
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    licenseNumber: String(row.license_number ?? ''),
    experienceYears: Number(row.experience_years ?? 1),
    homeCity: String(row.home_city ?? ''),
    rating: Number(row.rating ?? 4.8),
    status: (String(row.status || 'AVAILABLE') as DriverStatus),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapHistory(row: Record<string, unknown>): ShipmentStatusEvent {
  return {
    id: Number(row.id),
    shipmentId: String(row.shipment_id),
    fromStatus: row.from_status ? String(row.from_status) : null,
    toStatus: String(row.to_status) as ShipmentStatus,
    changedByUid: String(row.changed_by_uid),
    changedByRole: String(row.changed_by_role),
    changedByName: String(row.changed_by_name ?? ''),
    note: String(row.note ?? ''),
    createdAt: String(row.created_at),
  };
}

function mapShipment(row: Record<string, unknown>): MarketplaceShipment {
  return {
    id: String(row.id),
    shipmentCode: String(row.shipment_code),
    shipperUid: String(row.shipper_uid),
    shipperName: String(row.shipper_name ?? ''),
    shipperCompany: String(row.shipper_company ?? ''),
    shipperPhone: String(row.shipper_phone ?? ''),
    transporterUid: row.transporter_uid ? String(row.transporter_uid) : null,
    transporterName: String(row.transporter_name ?? ''),
    driverUid: row.driver_uid ? String(row.driver_uid) : null,
    driverName: String(row.driver_name ?? ''),
    truckId: row.truck_id ? String(row.truck_id) : null,
    truckRegistration: String(row.truck_registration ?? ''),
    pickupCity: String(row.pickup_city),
    pickupAddress: String(row.pickup_address ?? ''),
    pickupLat: Number(row.pickup_lat ?? 22.7196),
    pickupLng: Number(row.pickup_lng ?? 75.8577),
    destinationCity: String(row.destination_city),
    destinationAddress: String(row.destination_address ?? ''),
    destinationLat: Number(row.destination_lat ?? 19.076),
    destinationLng: Number(row.destination_lng ?? 72.8777),
    goodsType: String(row.goods_type),
    weightTons: Number(row.weight_tons ?? 0),
    truckType: String(row.truck_type),
    budgetInr: Number(row.budget_inr ?? 0),
    pickupDate: String(row.pickup_date),
    instructions: String(row.instructions ?? ''),
    status: String(row.status) as ShipmentStatus,
    isReturnLoad: Boolean(row.is_return_load),
    parentShipmentId: row.parent_shipment_id ? String(row.parent_shipment_id) : null,
    distanceKm: Number(row.distance_km ?? 0),
    highwayTag: String(row.highway_tag ?? 'NH Corridor'),
    estimatedDurationHrs: Number(row.estimated_duration_hrs ?? 0),
    estimatedDriveHrs: Number(row.estimated_drive_hrs ?? 0),
    estimatedRestHrs: Number(row.estimated_rest_hrs ?? 0),
    estimatedBufferHrs: Number(row.estimated_buffer_hrs ?? 0),
    estimatedPickupAt: row.estimated_pickup_at ? String(row.estimated_pickup_at) : null,
    etaAt: row.eta_at ? String(row.eta_at) : null,
    weatherCondition: String(row.weather_condition ?? 'Clear'),
    weatherRisk: (String(row.weather_risk || 'LOW') as 'LOW' | 'MODERATE' | 'HIGH'),
    recommendedRoute: String(row.recommended_route ?? ''),
    deliveryProofNote: String(row.delivery_proof_note ?? ''),
    deliveryProofAt: row.delivery_proof_at ? String(row.delivery_proof_at) : null,
    deliveredAt: row.delivered_at ? String(row.delivered_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapNotification(row: Record<string, unknown>): MarketplaceNotification {
  return {
    id: String(row.id),
    recipientUid: String(row.recipient_uid),
    recipientRole: String(row.recipient_role) as AppRole,
    type: String(row.type),
    priority: (String(row.priority || 'NORMAL') as 'HIGH' | 'NORMAL'),
    title: String(row.title),
    message: String(row.message),
    shipmentId: row.shipment_id ? String(row.shipment_id) : null,
    returnMatchId: row.return_match_id ? String(row.return_match_id) : null,
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : {},
    isRead: Boolean(row.is_read),
    createdAt: String(row.created_at),
  };
}

function mapMatch(row: Record<string, unknown>): ReturnLoadMatchRecord {
  return {
    id: String(row.id),
    outboundShipmentId: String(row.outbound_shipment_id),
    returnShipmentId: String(row.return_shipment_id),
    transporterUid: String(row.transporter_uid),
    truckId: row.truck_id ? String(row.truck_id) : null,
    driverUid: row.driver_uid ? String(row.driver_uid) : null,
    matchScore: Number(row.match_score ?? 0),
    compatibilityBreakdown:
      row.compatibility_breakdown && typeof row.compatibility_breakdown === 'object'
        ? (row.compatibility_breakdown as ReturnLoadMatchRecord['compatibilityBreakdown'])
        : {},
    estimatedReturnDistanceKm: Number(row.estimated_return_distance_km ?? 0),
    deadheadKm: Number(row.deadhead_km ?? 0),
    expectedEarningsInr: Number(row.expected_earnings_inr ?? 0),
    estimatedFuelSavedLitres: Number(row.estimated_fuel_saved_litres ?? 0),
    estimatedCo2SavedKg: Number(row.estimated_co2_saved_kg ?? 0),
    matchReason: String(row.match_reason ?? ''),
    status: String(row.status) as ReturnLoadMatchRecord['status'],
    createdAt: String(row.created_at),
    respondedAt: row.responded_at ? String(row.responded_at) : null,
  };
}

/* =========================== Profile Sync ================================= */

export async function syncUnifiedProfile(input: {
  userId: number;
  uid: string;
  role: AppRole | null;
  fullName: string;
  companyName?: string;
  email?: string;
  phone?: string;
  city?: string;
}): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    await supabase.from('profiles').upsert(
      {
        user_id: input.userId,
        uid: input.uid,
        role: input.role,
        full_name: input.fullName,
        company_name: input.companyName ?? '',
        email: input.email ?? '',
        phone: input.phone ?? '',
        city: input.city ?? '',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'uid' }
    );
  } catch {
    // Non-fatal if profiles table hasn't been created yet
  }
}

/* =========================== Notifications ================================ */

export async function createNotification(input: {
  recipientUid: string;
  recipientRole: AppRole;
  type: string;
  priority?: 'HIGH' | 'NORMAL';
  title: string;
  message: string;
  shipmentId?: string | null;
  returnMatchId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    await supabase.from('notifications').insert({
      recipient_uid: input.recipientUid,
      recipient_role: input.recipientRole,
      type: input.type,
      priority: input.priority ?? 'NORMAL',
      title: input.title,
      message: input.message,
      shipment_id: input.shipmentId ?? null,
      return_match_id: input.returnMatchId ?? null,
      metadata: input.metadata ?? {},
      is_read: false,
    });
  } catch (err) {
    console.error('[marketplace] createNotification warning:', err);
  }
}

export async function listNotifications(
  recipientUid: string
): Promise<{ notifications: MarketplaceNotification[]; unreadCount: number }> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('recipient_uid', recipientUid)
      .order('is_read', { ascending: true })
      .order('priority', { ascending: true }) // 'HIGH' < 'NORMAL' alphabetically!
      .order('created_at', { ascending: false })
      .limit(60);
    if (error) handleDbError('listing notifications', error);
    const list = (data ?? []).map((r) => mapNotification(r as Record<string, unknown>));
    return {
      notifications: list,
      unreadCount: list.filter((n) => !n.isRead).length,
    };
  } catch (err) {
    handleDbError('listing notifications', err);
  }
}

export async function markNotificationsRead(
  recipientUid: string,
  notificationId?: string
): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    let q = supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_uid', recipientUid);
    if (notificationId) {
      q = q.eq('id', notificationId);
    }
    const { error } = await q;
    if (error) handleDbError('marking notifications read', error);
  } catch (err) {
    handleDbError('marking notifications read', err);
  }
}

/* =========================== Fleet: Trucks ================================ */

export async function listTransporterTrucks(
  transporterUid: string
): Promise<MarketplaceTruck[]> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('trucks')
      .select('*')
      .eq('transporter_uid', transporterUid)
      .order('created_at', { ascending: false });
    if (error) handleDbError('listing trucks', error);
    return (data ?? []).map((r) => mapTruck(r as Record<string, unknown>));
  } catch (err) {
    handleDbError('listing trucks', err);
  }
}

export async function createTruck(
  transporterUid: string,
  input: {
    registrationNumber: string;
    truckType: string;
    capacityTons: number;
    currentCity: string;
    mileageKmPerLitre?: number;
  }
): Promise<MarketplaceTruck> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('trucks')
      .insert({
        transporter_uid: transporterUid,
        registration_number: input.registrationNumber.trim().toUpperCase(),
        truck_type: input.truckType.trim(),
        capacity_tons: input.capacityTons,
        current_city: input.currentCity.trim(),
        mileage_km_per_litre: input.mileageKmPerLitre ?? 3.8,
        status: 'AVAILABLE',
      })
      .select('*')
      .single();
    if (error) handleDbError('creating truck', error);
    return mapTruck(data as Record<string, unknown>);
  } catch (err) {
    handleDbError('creating truck', err);
  }
}

export async function updateTruckStatus(
  transporterUid: string,
  truckId: string,
  status: TruckStatus,
  currentCity?: string
): Promise<MarketplaceTruck> {
  try {
    const supabase = getSupabaseAdmin();
    const payload: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (currentCity !== undefined) payload.current_city = currentCity.trim();
    const { data, error } = await supabase
      .from('trucks')
      .update(payload)
      .eq('id', truckId)
      .eq('transporter_uid', transporterUid)
      .select('*')
      .single();
    if (error) handleDbError('updating truck', error);
    return mapTruck(data as Record<string, unknown>);
  } catch (err) {
    handleDbError('updating truck', err);
  }
}

/* =========================== Fleet: Drivers =============================== */

export async function listTransporterDrivers(
  transporterUid: string
): Promise<MarketplaceDriver[]> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('drivers')
      .select('*')
      .eq('transporter_uid', transporterUid)
      .order('created_at', { ascending: false });
    if (error) handleDbError('listing drivers', error);
    return (data ?? []).map((r) => mapDriver(r as Record<string, unknown>));
  } catch (err) {
    handleDbError('listing drivers', err);
  }
}

export async function createTransporterDriverAccount(
  transporterUid: string,
  input: {
    fullName: string;
    phone: string;
    email?: string;
    password: string;
    licenseNumber: string;
    experienceYears: number;
    homeCity: string;
  }
): Promise<MarketplaceDriver> {
  try {
    const supabase = getSupabaseAdmin();
    const cleanPhone = input.phone.trim();
    const cleanEmail = (input.email ?? '').trim().toLowerCase();

    // Ensure phone/email not already taken
    const { data: existingPhone } = await supabase
      .from('users')
      .select('id')
      .eq('phone', cleanPhone)
      .maybeSingle();
    if (existingPhone) {
      throw new MarketplaceError(
        'A user account already exists with this driver mobile number.',
        409
      );
    }
    if (cleanEmail) {
      const { data: existingEmail } = await supabase
        .from('users')
        .select('id')
        .eq('email', cleanEmail)
        .maybeSingle();
      if (existingEmail) {
        throw new MarketplaceError(
          'A user account already exists with this driver email.',
          409
        );
      }
    }

    const driverUid = `drv_${crypto.randomBytes(10).toString('hex')}`;
    const { data: createdUser, error: userErr } = await supabase
      .from('users')
      .insert({
        uid: driverUid,
        email: cleanEmail,
        phone: cleanPhone,
        password_hash: hashPassword(input.password),
        auth_provider: cleanPhone ? 'phone' : 'email',
        display_name: input.fullName.trim(),
        role: 'driver',
        preferred_language: 'en',
        onboarding_completed: true,
      })
      .select('id, uid')
      .single();
    if (userErr) handleDbError('creating driver user account', userErr);

    await supabase.from('driver_profiles').upsert(
      {
        user_id: createdUser.id,
        full_name: input.fullName.trim(),
        phone: cleanPhone,
        license_number: input.licenseNumber.trim().toUpperCase(),
        license_type: 'HMV',
        experience_years: input.experienceYears,
        vehicle_number: '',
        home_city: input.homeCity.trim(),
        emergency_contact: cleanPhone,
      },
      { onConflict: 'user_id' }
    );

    await syncUnifiedProfile({
      userId: Number(createdUser.id),
      uid: driverUid,
      role: 'driver',
      fullName: input.fullName.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      city: input.homeCity.trim(),
    });

    const { data: driverRow, error: drvErr } = await supabase
      .from('drivers')
      .insert({
        transporter_uid: transporterUid,
        driver_uid: driverUid,
        full_name: input.fullName.trim(),
        phone: cleanPhone,
        email: cleanEmail,
        license_number: input.licenseNumber.trim().toUpperCase(),
        experience_years: input.experienceYears,
        home_city: input.homeCity.trim(),
        status: 'AVAILABLE',
      })
      .select('*')
      .single();
    if (drvErr) handleDbError('linking driver to transporter', drvErr);
    return mapDriver(driverRow as Record<string, unknown>);
  } catch (err) {
    handleDbError('creating driver account', err);
  }
}

/* =========================== Shipments ==================================== */

async function recordHistory(input: {
  shipmentId: string;
  fromStatus: string | null;
  toStatus: ShipmentStatus;
  changedByUid: string;
  changedByRole: string;
  changedByName: string;
  note: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('shipment_status_history').insert({
    shipment_id: input.shipmentId,
    from_status: input.fromStatus,
    to_status: input.toStatus,
    changed_by_uid: input.changedByUid,
    changed_by_role: input.changedByRole,
    changed_by_name: input.changedByName,
    note: input.note,
  });
  if (error) handleDbError('recording shipment history', error);
}

async function attachHistories(
  shipments: MarketplaceShipment[]
): Promise<MarketplaceShipment[]> {
  if (shipments.length === 0) return shipments;
  const supabase = getSupabaseAdmin();
  const ids = shipments.map((s) => s.id);
  const { data } = await supabase
    .from('shipment_status_history')
    .select('*')
    .in('shipment_id', ids)
    .order('created_at', { ascending: true });
  const map = new Map<string, ShipmentStatusEvent[]>();
  for (const row of data ?? []) {
    const ev = mapHistory(row as Record<string, unknown>);
    const list = map.get(ev.shipmentId) ?? [];
    list.push(ev);
    map.set(ev.shipmentId, list);
  }
  return shipments.map((s) => ({ ...s, history: map.get(s.id) ?? [] }));
}

export async function createShipment(input: {
  shipperUid: string;
  shipperName: string;
  shipperCompany: string;
  shipperPhone: string;
  pickupCity: string;
  pickupAddress: string;
  destinationCity: string;
  destinationAddress: string;
  goodsType: string;
  weightTons: number;
  truckType: string;
  budgetInr: number;
  pickupDate: string;
  instructions: string;
}): Promise<{ shipment: MarketplaceShipment; returnMatchesCreated: number }> {
  try {
    const supabase = getSupabaseAdmin();
    const eta = calculateShipmentEta({
      originCity: input.pickupCity,
      destinationCity: input.destinationCity,
      truckType: input.truckType,
      pickupDate: input.pickupDate,
      status: 'PENDING',
    });
    const { originCoords, destinationCoords } = await import(
      '../../lib/logistics-engine.ts'
    ).then((m) => m.estimateRoadCorridor(input.pickupCity, input.destinationCity));

    const shipmentCode = generateShipmentCode();

    const { data, error } = await supabase
      .from('shipments')
      .insert({
        shipment_code: shipmentCode,
        shipper_uid: input.shipperUid,
        shipper_name: input.shipperName,
        shipper_company: input.shipperCompany,
        shipper_phone: input.shipperPhone,
        pickup_city: input.pickupCity.trim(),
        pickup_address: input.pickupAddress.trim(),
        pickup_lat: originCoords.lat,
        pickup_lng: originCoords.lng,
        destination_city: input.destinationCity.trim(),
        destination_address: input.destinationAddress.trim(),
        destination_lat: destinationCoords.lat,
        destination_lng: destinationCoords.lng,
        goods_type: input.goodsType.trim(),
        weight_tons: input.weightTons,
        truck_type: input.truckType.trim(),
        budget_inr: input.budgetInr,
        pickup_date: input.pickupDate,
        instructions: input.instructions.trim(),
        status: 'PENDING',
        distance_km: eta.distanceKm,
        highway_tag: eta.highwayTag,
        estimated_duration_hrs: eta.estimatedDurationHrs,
        estimated_drive_hrs: eta.estimatedDriveHrs,
        estimated_rest_hrs: eta.estimatedRestHrs,
        estimated_buffer_hrs: eta.estimatedBufferHrs,
        estimated_pickup_at: eta.estimatedPickupAt,
        eta_at: eta.etaAt,
        weather_condition: eta.weatherCondition,
        weather_risk: eta.weatherRisk,
        recommended_route: eta.recommendedRoute,
      })
      .select('*')
      .single();
    if (error) handleDbError('creating shipment', error);

    const shipment = mapShipment(data as Record<string, unknown>);

    await recordHistory({
      shipmentId: shipment.id,
      fromStatus: null,
      toStatus: 'PENDING',
      changedByUid: input.shipperUid,
      changedByRole: 'shipper',
      changedByName: input.shipperCompany || input.shipperName,
      note: `Shipment ${shipment.shipmentCode} created (${shipment.pickupCity} → ${shipment.destinationCity}).`,
    });

    await createNotification({
      recipientUid: input.shipperUid,
      recipientRole: 'shipper',
      type: 'SHIPMENT_CREATED',
      priority: 'NORMAL',
      title: 'Shipment Created Successfully',
      message: `${shipment.shipmentCode}: ${shipment.pickupCity} → ${shipment.destinationCity} (${shipment.weightTons}T, ₹${shipment.budgetInr.toLocaleString('en-IN')}) is now live in the transporter marketplace.`,
      shipmentId: shipment.id,
    });

    // Notify transporters & run automatic AI return-load matching!
    const returnMatchesCreated = await runReturnLoadMatchingForNewShipment(shipment);

    const { data: transporters } = await supabase
      .from('users')
      .select('uid')
      .eq('role', 'transporter');
    for (const tr of transporters ?? []) {
      const trUid = String(tr.uid);
      await createNotification({
        recipientUid: trUid,
        recipientRole: 'transporter',
        type: 'NEW_SHIPMENT_AVAILABLE',
        priority: 'NORMAL',
        title: `New Shipment: ${shipment.pickupCity} → ${shipment.destinationCity}`,
        message: `${shipment.shipmentCode} · ${shipment.goodsType} (${shipment.weightTons}T) · Budget ₹${shipment.budgetInr.toLocaleString('en-IN')}`,
        shipmentId: shipment.id,
      });
    }

    const [enriched] = await attachHistories([shipment]);
    return { shipment: enriched, returnMatchesCreated };
  } catch (err) {
    handleDbError('creating shipment', err);
  }
}

export async function listShipmentsForRole(
  callerUid: string,
  role: AppRole,
  filters?: {
    origin?: string;
    destination?: string;
    truckType?: string;
    minWeight?: number;
    maxWeight?: number;
    minBudget?: number;
    maxBudget?: number;
    status?: string;
  }
): Promise<MarketplaceShipment[]> {
  try {
    const supabase = getSupabaseAdmin();
    let q = supabase.from('shipments').select('*');

    if (role === 'shipper') {
      q = q.eq('shipper_uid', callerUid);
    } else if (role === 'driver') {
      q = q.eq('driver_uid', callerUid);
    } else {
      // Transporter sees PENDING marketplace shipments + their own accepted/assigned/completed
      q = q.or(`status.eq.PENDING,transporter_uid.eq.${callerUid}`);
    }

    if (filters?.origin) {
      q = q.ilike('pickup_city', `%${filters.origin.trim()}%`);
    }
    if (filters?.destination) {
      q = q.ilike('destination_city', `%${filters.destination.trim()}%`);
    }
    if (filters?.truckType) {
      q = q.ilike('truck_type', `%${filters.truckType.trim()}%`);
    }
    if (typeof filters?.minWeight === 'number' && !Number.isNaN(filters.minWeight)) {
      q = q.gte('weight_tons', filters.minWeight);
    }
    if (typeof filters?.maxWeight === 'number' && !Number.isNaN(filters.maxWeight)) {
      q = q.lte('weight_tons', filters.maxWeight);
    }
    if (typeof filters?.minBudget === 'number' && !Number.isNaN(filters.minBudget)) {
      q = q.gte('budget_inr', filters.minBudget);
    }
    if (typeof filters?.maxBudget === 'number' && !Number.isNaN(filters.maxBudget)) {
      q = q.lte('budget_inr', filters.maxBudget);
    }
    if (filters?.status) {
      q = q.eq('status', filters.status);
    }

    const { data, error } = await q.order('created_at', { ascending: false }).limit(100);
    if (error) handleDbError('listing shipments', error);

    let rows = (data ?? []).map((r) => ({
      raw: r as Record<string, unknown>,
      mapped: mapShipment(r as Record<string, unknown>),
    }));

    // Exclude shipments this transporter explicitly rejected from their PENDING feed
    if (role === 'transporter') {
      rows = rows.filter(({ raw, mapped }) => {
        if (mapped.status !== 'PENDING') return true;
        const rejected = Array.isArray(raw.rejected_by_transporters)
          ? raw.rejected_by_transporters
          : [];
        return !rejected.includes(callerUid);
      });
    }

    return attachHistories(rows.map((r) => r.mapped));
  } catch (err) {
    handleDbError('listing shipments', err);
  }
}

export async function getShipmentByIdAuthorized(
  shipmentId: string,
  callerUid: string,
  role: AppRole
): Promise<MarketplaceShipment> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', shipmentId)
      .maybeSingle();
    if (error) handleDbError('loading shipment', error);
    if (!data) throw new MarketplaceError('Shipment not found.', 404);
    const s = mapShipment(data as Record<string, unknown>);

    const allowed =
      (role === 'shipper' && s.shipperUid === callerUid) ||
      (role === 'driver' && s.driverUid === callerUid) ||
      (role === 'transporter' &&
        (s.status === 'PENDING' || s.transporterUid === callerUid));
    if (!allowed) {
      throw new MarketplaceError('You are not authorized to view this shipment.', 403);
    }
    const [enriched] = await attachHistories([s]);
    return enriched;
  } catch (err) {
    handleDbError('loading shipment', err);
  }
}

export async function cancelShipmentByShipper(
  shipmentId: string,
  shipperUid: string,
  shipperName: string,
  reason?: string
): Promise<MarketplaceShipment> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: existing, error } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', shipmentId)
      .maybeSingle();
    if (error) handleDbError('fetching shipment to cancel', error);
    if (!existing) throw new MarketplaceError('Shipment not found.', 404);
    const s = mapShipment(existing as Record<string, unknown>);
    if (s.shipperUid !== shipperUid) {
      throw new MarketplaceError('Only the owning shipper can cancel this shipment.', 403);
    }
    if (!canCancelShipment(s.status)) {
      throw new MarketplaceError(
        `Shipment cannot be cancelled after driver assignment (current status: ${s.status}).`,
        400
      );
    }

    const { data: updated, error: updErr } = await supabase
      .from('shipments')
      .update({
        status: 'CANCELLED',
        updated_at: new Date().toISOString(),
      })
      .eq('id', shipmentId)
      .select('*')
      .single();
    if (updErr) handleDbError('cancelling shipment', updErr);

    await recordHistory({
      shipmentId,
      fromStatus: s.status,
      toStatus: 'CANCELLED',
      changedByUid: shipperUid,
      changedByRole: 'shipper',
      changedByName: shipperName,
      note: reason?.trim() || 'Cancelled by shipper before driver assignment.',
    });

    if (s.transporterUid) {
      await createNotification({
        recipientUid: s.transporterUid,
        recipientRole: 'transporter',
        type: 'SHIPMENT_CANCELLED',
        priority: 'NORMAL',
        title: `Shipment Cancelled (${s.shipmentCode})`,
        message: `${s.pickupCity} → ${s.destinationCity} was cancelled by the shipper.`,
        shipmentId,
      });
    }

    const [enriched] = await attachHistories([mapShipment(updated as Record<string, unknown>)]);
    return enriched;
  } catch (err) {
    handleDbError('cancelling shipment', err);
  }
}

export async function acceptShipmentByTransporter(input: {
  shipmentId: string;
  transporterUid: string;
  transporterName: string;
  parentShipmentId?: string | null;
  isReturnLoad?: boolean;
}): Promise<MarketplaceShipment> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: existing, error } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', input.shipmentId)
      .maybeSingle();
    if (error) handleDbError('fetching shipment to accept', error);
    if (!existing) throw new MarketplaceError('Shipment not found.', 404);
    const s = mapShipment(existing as Record<string, unknown>);
    if (s.status !== 'PENDING') {
      throw new MarketplaceError(
        `Shipment is no longer available (status: ${s.status}).`,
        409
      );
    }

    const { data: updated, error: updErr } = await supabase
      .from('shipments')
      .update({
        status: 'ACCEPTED',
        transporter_uid: input.transporterUid,
        transporter_name: input.transporterName,
        is_return_load: Boolean(input.isReturnLoad || s.isReturnLoad),
        parent_shipment_id: input.parentShipmentId ?? s.parentShipmentId ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.shipmentId)
      .eq('status', 'PENDING')
      .select('*')
      .single();
    if (updErr) handleDbError('accepting shipment', updErr);

    const mapped = mapShipment(updated as Record<string, unknown>);

    await recordHistory({
      shipmentId: mapped.id,
      fromStatus: 'PENDING',
      toStatus: 'ACCEPTED',
      changedByUid: input.transporterUid,
      changedByRole: 'transporter',
      changedByName: input.transporterName,
      note: input.isReturnLoad
        ? `Accepted as AI-matched RETURN LOAD by ${input.transporterName}.`
        : `Accepted by transporter ${input.transporterName}.`,
    });

    await createNotification({
      recipientUid: mapped.shipperUid,
      recipientRole: 'shipper',
      type: 'SHIPMENT_ACCEPTED',
      priority: 'NORMAL',
      title: `Transporter Accepted (${mapped.shipmentCode})`,
      message: `${input.transporterName} accepted your ${mapped.pickupCity} → ${mapped.destinationCity} shipment and will assign a truck & driver shortly.`,
      shipmentId: mapped.id,
    });

    // Run return-load matching for this transporter's newly accepted outgoing shipment
    if (!mapped.isReturnLoad) {
      await runReturnLoadMatchingForOutbound(mapped, input.transporterUid);
    }

    const [enriched] = await attachHistories([mapped]);
    return enriched;
  } catch (err) {
    handleDbError('accepting shipment', err);
  }
}

export async function rejectShipmentByTransporter(
  shipmentId: string,
  transporterUid: string
): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('shipments')
      .select('rejected_by_transporters, status')
      .eq('id', shipmentId)
      .maybeSingle();
    if (error) handleDbError('rejecting shipment', error);
    if (!data) throw new MarketplaceError('Shipment not found.', 404);
    const list = Array.isArray(data.rejected_by_transporters)
      ? [...data.rejected_by_transporters]
      : [];
    if (!list.includes(transporterUid)) {
      list.push(transporterUid);
      const { error: updErr } = await supabase
        .from('shipments')
        .update({ rejected_by_transporters: list })
        .eq('id', shipmentId);
      if (updErr) handleDbError('saving rejected shipment', updErr);
    }
  } catch (err) {
    handleDbError('rejecting shipment', err);
  }
}

export async function assignTruckAndDriver(input: {
  shipmentId: string;
  transporterUid: string;
  transporterName: string;
  truckId: string;
  driverUid: string;
}): Promise<MarketplaceShipment> {
  try {
    const supabase = getSupabaseAdmin();

    // 1. Validate shipment ownership & state
    const { data: shipRow, error: shipErr } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', input.shipmentId)
      .maybeSingle();
    if (shipErr) handleDbError('loading shipment for assignment', shipErr);
    if (!shipRow) throw new MarketplaceError('Shipment not found.', 404);
    const s = mapShipment(shipRow as Record<string, unknown>);
    if (s.transporterUid !== input.transporterUid) {
      throw new MarketplaceError(
        'Only the transporter who accepted this shipment can assign a truck and driver.',
        403
      );
    }
    if (s.status !== 'ACCEPTED' && s.status !== 'DRIVER_ASSIGNED') {
      throw new MarketplaceError(
        `Cannot assign truck/driver when shipment is ${s.status}.`,
        400
      );
    }

    // 2. Validate truck belongs to transporter
    const { data: truckRow } = await supabase
      .from('trucks')
      .select('*')
      .eq('id', input.truckId)
      .eq('transporter_uid', input.transporterUid)
      .maybeSingle();
    if (!truckRow) {
      throw new MarketplaceError(
        'Selected truck does not belong to your transporter fleet.',
        403
      );
    }
    const truck = mapTruck(truckRow as Record<string, unknown>);
    if (truck.status === 'MAINTENANCE') {
      throw new MarketplaceError('This truck is currently under maintenance.', 400);
    }

    // 3. Validate driver belongs to transporter
    const { data: driverRow } = await supabase
      .from('drivers')
      .select('*')
      .eq('driver_uid', input.driverUid)
      .eq('transporter_uid', input.transporterUid)
      .maybeSingle();
    if (!driverRow) {
      throw new MarketplaceError(
        'Selected driver does not belong to your transporter account.',
        403
      );
    }
    const driver = mapDriver(driverRow as Record<string, unknown>);

    // 4. Anti-double-booking check
    const { data: truckActive } = await supabase
      .from('assignments')
      .select('id, shipment_id')
      .eq('truck_id', truck.id)
      .in('status', ['ACTIVE', 'ACCEPTED'])
      .neq('shipment_id', s.id)
      .maybeSingle();
    if (truckActive) {
      throw new MarketplaceError(
        `Truck ${truck.registrationNumber} is already assigned to another active delivery. Complete it before reassigning.`,
        409
      );
    }

    const { data: driverActive } = await supabase
      .from('assignments')
      .select('id, shipment_id')
      .eq('driver_uid', driver.driverUid)
      .in('status', ['ACTIVE', 'ACCEPTED'])
      .neq('shipment_id', s.id)
      .maybeSingle();
    if (driverActive) {
      throw new MarketplaceError(
        `Driver ${driver.fullName} is already assigned to another active delivery. Complete it before reassigning.`,
        409
      );
    }

    // Close any prior assignment on this shipment (reassignment support)
    await supabase
      .from('assignments')
      .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
      .eq('shipment_id', s.id)
      .in('status', ['ACTIVE', 'ACCEPTED']);

    // 5. Create assignment record
    const { error: asgErr } = await supabase.from('assignments').insert({
      shipment_id: s.id,
      transporter_uid: input.transporterUid,
      truck_id: truck.id,
      driver_uid: driver.driverUid,
      status: 'ACTIVE',
    });
    if (asgErr) handleDbError('creating assignment', asgErr);

    // 6. Update truck, driver, and shipment
    await supabase
      .from('trucks')
      .update({ status: 'ASSIGNED', updated_at: new Date().toISOString() })
      .eq('id', truck.id);
    await supabase
      .from('drivers')
      .update({ status: 'ASSIGNED', updated_at: new Date().toISOString() })
      .eq('driver_uid', driver.driverUid);

    const { data: updatedShip, error: updErr } = await supabase
      .from('shipments')
      .update({
        truck_id: truck.id,
        truck_registration: truck.registrationNumber,
        driver_uid: driver.driverUid,
        driver_name: driver.fullName,
        status: 'DRIVER_ASSIGNED',
        updated_at: new Date().toISOString(),
      })
      .eq('id', s.id)
      .select('*')
      .single();
    if (updErr) handleDbError('updating shipment with assignment', updErr);

    const mapped = mapShipment(updatedShip as Record<string, unknown>);

    await recordHistory({
      shipmentId: mapped.id,
      fromStatus: s.status,
      toStatus: 'DRIVER_ASSIGNED',
      changedByUid: input.transporterUid,
      changedByRole: 'transporter',
      changedByName: input.transporterName,
      note: `Assigned truck ${truck.registrationNumber} (${truck.truckType}) and driver ${driver.fullName}.`,
    });

    await createNotification({
      recipientUid: mapped.shipperUid,
      recipientRole: 'shipper',
      type: 'DRIVER_ASSIGNED',
      priority: 'NORMAL',
      title: `Driver & Truck Assigned (${mapped.shipmentCode})`,
      message: `${driver.fullName} with truck ${truck.registrationNumber} has been assigned to your ${mapped.pickupCity} → ${mapped.destinationCity} shipment.`,
      shipmentId: mapped.id,
    });

    await createNotification({
      recipientUid: driver.driverUid,
      recipientRole: 'driver',
      type: 'SHIPMENT_ASSIGNED',
      priority: 'HIGH',
      title: `New Shipment Assigned (${mapped.shipmentCode})`,
      message: `${mapped.pickupCity} → ${mapped.destinationCity} · ${mapped.goodsType} (${mapped.weightTons}T). Truck: ${truck.registrationNumber}.`,
      shipmentId: mapped.id,
    });

    const [enriched] = await attachHistories([mapped]);
    return enriched;
  } catch (err) {
    handleDbError('assigning truck and driver', err);
  }
}

export async function transitionShipmentStatus(input: {
  shipmentId: string;
  targetStatus: ShipmentStatus;
  callerUid: string;
  callerRole: AppRole;
  callerName: string;
  note?: string;
  deliveryProofNote?: string;
}): Promise<{ shipment: MarketplaceShipment; returnMatchesCreated: number }> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: row, error } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', input.shipmentId)
      .maybeSingle();
    if (error) handleDbError('loading shipment for status update', error);
    if (!row) throw new MarketplaceError('Shipment not found.', 404);
    const s = mapShipment(row as Record<string, unknown>);

    if (input.callerRole === 'driver' && s.driverUid !== input.callerUid) {
      throw new MarketplaceError(
        'Only the assigned driver can update this shipment.',
        403
      );
    }
    if (input.callerRole !== 'driver') {
      throw new MarketplaceError(
        'Only the assigned driver can advance delivery progress statuses.',
        403
      );
    }
    if (!isValidStatusTransition(s.status, input.targetStatus)) {
      throw new MarketplaceError(
        `Invalid status transition from ${s.status} to ${input.targetStatus}.`,
        400
      );
    }

    const nowIso = new Date().toISOString();
    const eta = calculateShipmentEta({
      originCity: s.pickupCity,
      destinationCity: s.destinationCity,
      truckType: s.truckType,
      pickupDate: s.pickupDate,
      status: input.targetStatus,
      weatherRisk: s.weatherRisk,
      weatherCondition: s.weatherCondition,
      distanceOverrideKm: s.distanceKm,
    });

    const updatePayload: Record<string, unknown> = {
      status: input.targetStatus,
      eta_at: s.etaAt || eta.etaAt,
      updated_at: nowIso,
    };
    if (input.targetStatus === 'DELIVERED') {
      updatePayload.delivered_at = nowIso;
      updatePayload.delivery_proof_at = nowIso;
      updatePayload.delivery_proof_note =
        input.deliveryProofNote?.trim() ||
        input.note?.trim() ||
        'Delivery confirmed by driver.';
    }

    const { data: updated, error: updErr } = await supabase
      .from('shipments')
      .update(updatePayload)
      .eq('id', s.id)
      .select('*')
      .single();
    if (updErr) handleDbError('updating shipment status', updErr);

    const mapped = mapShipment(updated as Record<string, unknown>);

    // Sync assignment, truck, and driver status
    if (input.targetStatus === 'DRIVER_ACCEPTED') {
      await supabase
        .from('assignments')
        .update({ status: 'ACCEPTED', accepted_at: nowIso, updated_at: nowIso })
        .eq('shipment_id', s.id)
        .eq('status', 'ACTIVE');
    } else if (input.targetStatus === 'IN_TRANSIT' || input.targetStatus === 'PICKED_UP') {
      if (s.truckId) {
        await supabase
          .from('trucks')
          .update({ status: 'IN_TRANSIT', updated_at: nowIso })
          .eq('id', s.truckId);
      }
      if (s.driverUid) {
        await supabase
          .from('drivers')
          .update({ status: 'IN_TRANSIT', updated_at: nowIso })
          .eq('driver_uid', s.driverUid);
      }
    } else if (input.targetStatus === 'DELIVERED') {
      await supabase
        .from('assignments')
        .update({ status: 'COMPLETED', completed_at: nowIso, updated_at: nowIso })
        .eq('shipment_id', s.id)
        .in('status', ['ACTIVE', 'ACCEPTED']);
      if (s.truckId) {
        await supabase
          .from('trucks')
          .update({
            status: 'AVAILABLE',
            current_city: s.destinationCity,
            updated_at: nowIso,
          })
          .eq('id', s.truckId);
      }
      if (s.driverUid) {
        await supabase
          .from('drivers')
          .update({
            status: 'AVAILABLE',
            home_city: s.destinationCity,
            updated_at: nowIso,
          })
          .eq('driver_uid', s.driverUid);
      }
      // Mark return load match COMPLETED if this delivery was a return load
      if (s.isReturnLoad) {
        await supabase
          .from('return_load_matches')
          .update({ status: 'COMPLETED', updated_at: nowIso })
          .eq('return_shipment_id', s.id)
          .in('status', ['ACCEPTED', 'ALERTED']);
      }
    }

    await recordHistory({
      shipmentId: s.id,
      fromStatus: s.status,
      toStatus: input.targetStatus,
      changedByUid: input.callerUid,
      changedByRole: 'driver',
      changedByName: input.callerName,
      note:
        input.deliveryProofNote?.trim() ||
        input.note?.trim() ||
        `Driver updated status to ${input.targetStatus.replace(/_/g, ' ')}.`,
    });

    const prettyStatus = input.targetStatus.replace(/_/g, ' ');
    await createNotification({
      recipientUid: s.shipperUid,
      recipientRole: 'shipper',
      type: `STATUS_${input.targetStatus}`,
      priority: input.targetStatus === 'DELIVERED' ? 'HIGH' : 'NORMAL',
      title: `${prettyStatus}: ${s.shipmentCode}`,
      message: `${input.callerName} updated your ${s.pickupCity} → ${s.destinationCity} shipment to ${prettyStatus}.${input.deliveryProofNote ? ` Proof: ${input.deliveryProofNote}` : ''}`,
      shipmentId: s.id,
    });
    if (s.transporterUid) {
      await createNotification({
        recipientUid: s.transporterUid,
        recipientRole: 'transporter',
        type: `DRIVER_${input.targetStatus}`,
        priority: input.targetStatus === 'DELIVERED' ? 'HIGH' : 'NORMAL',
        title: `Driver Update (${s.shipmentCode}): ${prettyStatus}`,
        message: `${input.callerName} marked ${s.pickupCity} → ${s.destinationCity} as ${prettyStatus}.`,
        shipmentId: s.id,
      });
    }

    // Automatically trigger AI Return Load Matching on delivery completion!
    let returnMatchesCreated = 0;
    if (input.targetStatus === 'DELIVERED' && s.transporterUid) {
      returnMatchesCreated = await runReturnLoadMatchingForOutbound(
        mapped,
        s.transporterUid
      );
    }

    const [enriched] = await attachHistories([mapped]);
    return { shipment: enriched, returnMatchesCreated };
  } catch (err) {
    handleDbError('updating shipment status', err);
  }
}

/* ==================== AI RETURN LOAD MATCHING ENGINE ====================== */

async function saveMatchAndAlert(input: {
  outbound: MarketplaceShipment;
  candidate: MarketplaceShipment;
  transporterUid: string;
  truckCapacityTons?: number;
  hasAvailableTruck?: boolean;
  hasAvailableDriver?: boolean;
}): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (input.outbound.id === input.candidate.id) return false;
  if (input.outbound.isReturnLoad) return false;

  const scoreResult = scoreReturnLoadCompatibility({
    outbound: {
      id: input.outbound.id,
      shipmentCode: input.outbound.shipmentCode,
      pickupCity: input.outbound.pickupCity,
      destinationCity: input.outbound.destinationCity,
      destinationCoords: {
        lat: input.outbound.destinationLat,
        lng: input.outbound.destinationLng,
      },
      pickupCoords: {
        lat: input.outbound.pickupLat,
        lng: input.outbound.pickupLng,
      },
      truckType: input.outbound.truckType,
      weightTons: input.outbound.weightTons,
      pickupDate: input.outbound.pickupDate,
      etaAt: input.outbound.etaAt,
      status: input.outbound.status,
    },
    candidate: {
      id: input.candidate.id,
      shipmentCode: input.candidate.shipmentCode,
      pickupCity: input.candidate.pickupCity,
      destinationCity: input.candidate.destinationCity,
      pickupCoords: {
        lat: input.candidate.pickupLat,
        lng: input.candidate.pickupLng,
      },
      destinationCoords: {
        lat: input.candidate.destinationLat,
        lng: input.candidate.destinationLng,
      },
      truckType: input.candidate.truckType,
      weightTons: input.candidate.weightTons,
      budgetInr: input.candidate.budgetInr,
      pickupDate: input.candidate.pickupDate,
      distanceKm: input.candidate.distanceKm,
    },
    truckCapacityTons: input.truckCapacityTons,
    hasAvailableTruck: input.hasAvailableTruck,
    hasAvailableDriver: input.hasAvailableDriver,
  });

  if (!scoreResult.isMatch) return false;

  const savings = calculateSustainabilityForReturnLeg(input.candidate.distanceKm);

  const { data: existing } = await supabase
    .from('return_load_matches')
    .select('id, status')
    .eq('outbound_shipment_id', input.outbound.id)
    .eq('return_shipment_id', input.candidate.id)
    .eq('transporter_uid', input.transporterUid)
    .maybeSingle();

  if (existing) {
    // Already alerted / handled
    return false;
  }

  const { data: inserted, error } = await supabase
    .from('return_load_matches')
    .insert({
      outbound_shipment_id: input.outbound.id,
      return_shipment_id: input.candidate.id,
      transporter_uid: input.transporterUid,
      truck_id: input.outbound.truckId,
      driver_uid: input.outbound.driverUid,
      match_score: scoreResult.score,
      compatibility_breakdown: scoreResult.breakdown,
      estimated_return_distance_km: input.candidate.distanceKm,
      deadhead_km: scoreResult.deadheadKm,
      expected_earnings_inr: input.candidate.budgetInr,
      estimated_fuel_saved_litres: savings.fuelSavedLitres,
      estimated_co2_saved_kg: savings.co2SavedKg,
      match_reason: scoreResult.matchReason,
      status: 'ALERTED',
    })
    .select('*')
    .single();
  if (error) return false;

  const matchId = String(inserted.id);

  await createNotification({
    recipientUid: input.transporterUid,
    recipientRole: 'transporter',
    type: 'RETURN_LOAD_MATCH',
    priority: 'HIGH',
    title: 'AI RETURN LOAD MATCH FOUND!',
    message: `Your truck (${input.outbound.pickupCity} → ${input.outbound.destinationCity}) matches ${input.candidate.pickupCity} → ${input.candidate.destinationCity} (${input.candidate.shipmentCode}, ₹${input.candidate.budgetInr.toLocaleString('en-IN')}, ${scoreResult.score}% match). Avoid an empty return journey!`,
    shipmentId: input.candidate.id,
    returnMatchId: matchId,
    metadata: {
      outboundRoute: `${input.outbound.pickupCity} → ${input.outbound.destinationCity}`,
      returnRoute: `${input.candidate.pickupCity} → ${input.candidate.destinationCity}`,
      matchScore: scoreResult.score,
      earningsInr: input.candidate.budgetInr,
      distanceKm: input.candidate.distanceKm,
      fuelSavedLitres: savings.fuelSavedLitres,
      co2SavedKg: savings.co2SavedKg,
    },
  });

  return true;
}

export async function runReturnLoadMatchingForNewShipment(
  newShipment: MarketplaceShipment
): Promise<number> {
  const supabase = getSupabaseAdmin();
  // Find active or recently delivered outgoing shipments belonging to transporters
  const { data: outbounds } = await supabase
    .from('shipments')
    .select('*')
    .not('transporter_uid', 'is', null)
    .in('status', [
      'ACCEPTED',
      'DRIVER_ASSIGNED',
      'DRIVER_ACCEPTED',
      'AT_PICKUP',
      'PICKED_UP',
      'IN_TRANSIT',
      'DELIVERED',
    ])
    .eq('is_return_load', false)
    .order('updated_at', { ascending: false })
    .limit(50);

  let created = 0;
  for (const raw of outbounds ?? []) {
    const out = mapShipment(raw as Record<string, unknown>);
    if (!out.transporterUid) continue;
    const ok = await saveMatchAndAlert({
      outbound: out,
      candidate: newShipment,
      transporterUid: out.transporterUid,
    });
    if (ok) created += 1;
  }
  return created;
}

export async function runReturnLoadMatchingForOutbound(
  outbound: MarketplaceShipment,
  transporterUid: string
): Promise<number> {
  const supabase = getSupabaseAdmin();
  const { data: candidates } = await supabase
    .from('shipments')
    .select('*')
    .eq('status', 'PENDING')
    .neq('id', outbound.id)
    .order('created_at', { ascending: false })
    .limit(50);

  let truckCapacityTons: number | undefined;
  if (outbound.truckId) {
    const { data: tr } = await supabase
      .from('trucks')
      .select('capacity_tons')
      .eq('id', outbound.truckId)
      .maybeSingle();
    if (tr) truckCapacityTons = Number(tr.capacity_tons);
  }

  let created = 0;
  for (const raw of candidates ?? []) {
    const cand = mapShipment(raw as Record<string, unknown>);
    const ok = await saveMatchAndAlert({
      outbound,
      candidate: cand,
      transporterUid,
      truckCapacityTons,
    });
    if (ok) created += 1;
  }
  return created;
}

export async function listReturnLoadMatchesForTransporter(
  transporterUid: string
): Promise<ReturnLoadMatchRecord[]> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('return_load_matches')
      .select('*')
      .eq('transporter_uid', transporterUid)
      .order('match_score', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) handleDbError('listing return load matches', error);

    const matches = (data ?? []).map((r) => mapMatch(r as Record<string, unknown>));
    if (matches.length === 0) return [];

    const shipIds = Array.from(
      new Set(
        matches.flatMap((m) => [m.outboundShipmentId, m.returnShipmentId])
      )
    );
    const { data: shipRows } = await supabase
      .from('shipments')
      .select('*')
      .in('id', shipIds);
    const shipMap = new Map<string, MarketplaceShipment>();
    for (const sr of shipRows ?? []) {
      const m = mapShipment(sr as Record<string, unknown>);
      shipMap.set(m.id, m);
    }

    return matches.map((m) => ({
      ...m,
      outboundShipment: shipMap.get(m.outboundShipmentId) ?? null,
      returnShipment: shipMap.get(m.returnShipmentId) ?? null,
    }));
  } catch (err) {
    handleDbError('listing return load matches', err);
  }
}

export async function respondToReturnLoadMatch(input: {
  matchId: string;
  transporterUid: string;
  transporterName: string;
  decision: 'ACCEPT' | 'REJECT';
}): Promise<{ match: ReturnLoadMatchRecord; shipment?: MarketplaceShipment }> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: row, error } = await supabase
      .from('return_load_matches')
      .select('*')
      .eq('id', input.matchId)
      .maybeSingle();
    if (error) handleDbError('loading return load match', error);
    if (!row) throw new MarketplaceError('Return load match not found.', 404);

    const match = mapMatch(row as Record<string, unknown>);
    if (match.transporterUid !== input.transporterUid) {
      throw new MarketplaceError('Not authorized for this return load match.', 403);
    }
    if (match.status !== 'ALERTED') {
      throw new MarketplaceError(
        `This return load opportunity has already been ${match.status.toLowerCase()}.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    if (input.decision === 'REJECT') {
      const { data: upd, error: uErr } = await supabase
        .from('return_load_matches')
        .update({ status: 'REJECTED', responded_at: nowIso, updated_at: nowIso })
        .eq('id', match.id)
        .select('*')
        .single();
      if (uErr) handleDbError('rejecting return load match', uErr);
      return { match: mapMatch(upd as Record<string, unknown>) };
    }

    // ACCEPT: accept the underlying return shipment & link it to the outbound trip
    const accepted = await acceptShipmentByTransporter({
      shipmentId: match.returnShipmentId,
      transporterUid: input.transporterUid,
      transporterName: input.transporterName,
      parentShipmentId: match.outboundShipmentId,
      isReturnLoad: true,
    });

    const { data: upd, error: uErr } = await supabase
      .from('return_load_matches')
      .update({ status: 'ACCEPTED', responded_at: nowIso, updated_at: nowIso })
      .eq('id', match.id)
      .select('*')
      .single();
    if (uErr) handleDbError('accepting return load match', uErr);

    // Mark notification(s) read for this match
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('return_match_id', match.id);

    return {
      match: mapMatch(upd as Record<string, unknown>),
      shipment: accepted,
    };
  } catch (err) {
    handleDbError('responding to return load match', err);
  }
}

/* ==================== Sustainability Metrics ============================== */

export async function getSustainabilityMetrics(
  callerUid: string,
  role: AppRole
): Promise<SustainabilitySummary> {
  try {
    const supabase = getSupabaseAdmin();

    // Matches scoped by role (transporter sees own; shipper sees overall return loads they created; driver sees assigned)
    let matchQuery = supabase.from('return_load_matches').select('*');
    let shipQuery = supabase.from('shipments').select('id, status, is_return_load, distance_km');

    if (role === 'transporter') {
      matchQuery = matchQuery.eq('transporter_uid', callerUid);
      shipQuery = shipQuery.eq('transporter_uid', callerUid);
    } else if (role === 'shipper') {
      shipQuery = shipQuery.eq('shipper_uid', callerUid);
    } else {
      shipQuery = shipQuery.eq('driver_uid', callerUid);
    }

    const [{ data: matchRows }, { data: shipRows }] = await Promise.all([
      matchQuery,
      shipQuery,
    ]);

    const ships = (shipRows ?? []) as Array<{
      id: string;
      status: string;
      is_return_load: boolean;
      distance_km: number;
    }>;

    const completedReturnShipments = ships.filter(
      (s) => s.status === 'DELIVERED' && s.is_return_load
    );
    const activeReturnShipments = ships.filter(
      (s) =>
        s.is_return_load &&
        s.status !== 'DELIVERED' &&
        s.status !== 'CANCELLED'
    );

    let totalEmptyKm = 0;
    for (const s of completedReturnShipments) {
      totalEmptyKm += Number(s.distance_km || 0);
    }
    const calc = calculateSustainabilityForReturnLeg(totalEmptyKm);

    const matchedCount =
      role === 'transporter'
        ? (matchRows ?? []).filter((m) =>
            ['ALERTED', 'ACCEPTED', 'COMPLETED'].includes(String(m.status))
          ).length
        : completedReturnShipments.length + activeReturnShipments.length;

    return {
      emptyReturnTripsAvoided: completedReturnShipments.length,
      returnLoadsMatched: matchedCount,
      returnLoadsActive: activeReturnShipments.length,
      estimatedEmptyKmAvoided: calc.emptyKmAvoided,
      estimatedFuelSavedLitres: calc.fuelSavedLitres,
      estimatedCo2SavedKg: calc.co2SavedKg,
      estimatedCostSavedInr: calc.estimatedCostSavedInr,
      completedShipmentsCount: ships.filter((s) => s.status === 'DELIVERED').length,
      assumptions: {
        avgTruckKmPerLitre: SUSTAINABILITY_ASSUMPTIONS.avgTruckKmPerLitre,
        co2KgPerLitreDiesel: SUSTAINABILITY_ASSUMPTIONS.co2KgPerLitreDiesel,
        dieselPriceInrPerLitre: SUSTAINABILITY_ASSUMPTIONS.dieselPriceInrPerLitre,
        isEstimate: true,
        note: 'Estimated strictly from COMPLETED return-load deliveries using 3.8 km/L HCV efficiency and 2.68 kg CO₂/L diesel factor (IPCC benchmark).',
      },
    };
  } catch (err) {
    handleDbError('calculating sustainability metrics', err);
  }
}

/* ==================== Real Demo Accounts Provisioning ===================== */

export const DEMO_ACCOUNTS = {
  shipper: {
    uid: 'demo_shipper_truckbuddy',
    email: 'shipper.demo@truckbuddy.ai',
    phone: '9826011101',
    password: 'DemoPassword@123',
    displayName: 'Aarav Patel (Demo Shipper)',
    companyName: 'Narmada Agro Exports Pvt Ltd',
    city: 'Indore',
  },
  transporter: {
    uid: 'demo_transporter_truckbuddy',
    email: 'transporter.demo@truckbuddy.ai',
    phone: '9826011102',
    password: 'DemoPassword@123',
    displayName: 'Rajesh Sharma (Demo Transporter)',
    companyName: 'Malwa Express Logistics',
    city: 'Indore',
  },
  driver: {
    uid: 'demo_driver_truckbuddy',
    email: 'driver.demo@truckbuddy.ai',
    phone: '9826011103',
    password: 'DemoPassword@123',
    displayName: 'Vikram Singh (Demo Driver)',
    licenseNumber: 'MP09-20190044821',
    city: 'Indore',
  },
} as const;

export async function ensureDemoAccounts(): Promise<{
  created: string[];
  accounts: Array<{ role: AppRole; email: string; phone: string; note: string }>;
}> {
  const supabase = getSupabaseAdmin();
  const created: string[] = [];

  // 1. Shipper demo account
  const ensureUser = async (spec: {
    uid: string;
    email: string;
    phone: string;
    password: string;
    displayName: string;
    role: AppRole;
  }): Promise<number> => {
    const { data: existing } = await supabase
      .from('users')
      .select('id, uid')
      .eq('uid', spec.uid)
      .maybeSingle();
    if (existing) {
      return Number(existing.id);
    }
    const { data: inserted, error } = await supabase
      .from('users')
      .insert({
        uid: spec.uid,
        email: spec.email,
        phone: spec.phone,
        password_hash: hashPassword(spec.password),
        auth_provider: 'email',
        display_name: spec.displayName,
        role: spec.role,
        preferred_language: 'en',
        onboarding_completed: true,
      })
      .select('id')
      .single();
    if (error) handleDbError(`provisioning demo ${spec.role}`, error);
    created.push(spec.role);
    return Number(inserted.id);
  };

  const shipperId = await ensureUser({
    ...DEMO_ACCOUNTS.shipper,
    role: 'shipper',
  });
  await supabase.from('shipper_profiles').upsert(
    {
      user_id: shipperId,
      full_name: DEMO_ACCOUNTS.shipper.displayName,
      company_name: DEMO_ACCOUNTS.shipper.companyName,
      phone: DEMO_ACCOUNTS.shipper.phone,
      gstin: '23AABCN1234F1Z5',
      cargo_category: 'FMCG & Packaged Goods',
      dispatch_city: DEMO_ACCOUNTS.shipper.city,
      membership_plan: 'PREMIUM',
      rides_remaining: 50,
    },
    { onConflict: 'user_id' }
  );
  await syncUnifiedProfile({
    userId: shipperId,
    uid: DEMO_ACCOUNTS.shipper.uid,
    role: 'shipper',
    fullName: DEMO_ACCOUNTS.shipper.displayName,
    companyName: DEMO_ACCOUNTS.shipper.companyName,
    email: DEMO_ACCOUNTS.shipper.email,
    phone: DEMO_ACCOUNTS.shipper.phone,
    city: DEMO_ACCOUNTS.shipper.city,
  });

  const transporterId = await ensureUser({
    ...DEMO_ACCOUNTS.transporter,
    role: 'transporter',
  });
  await supabase.from('transporter_profiles').upsert(
    {
      user_id: transporterId,
      owner_name: DEMO_ACCOUNTS.transporter.displayName,
      company_name: DEMO_ACCOUNTS.transporter.companyName,
      phone: DEMO_ACCOUNTS.transporter.phone,
      fleet_size: 1,
      gstin: '23AABCM5678G1Z9',
      permit_number: 'NP-MP-2026-8821',
      operating_corridor: 'Indore ↔ Mumbai',
      base_city: DEMO_ACCOUNTS.transporter.city,
    },
    { onConflict: 'user_id' }
  );
  await syncUnifiedProfile({
    userId: transporterId,
    uid: DEMO_ACCOUNTS.transporter.uid,
    role: 'transporter',
    fullName: DEMO_ACCOUNTS.transporter.displayName,
    companyName: DEMO_ACCOUNTS.transporter.companyName,
    email: DEMO_ACCOUNTS.transporter.email,
    phone: DEMO_ACCOUNTS.transporter.phone,
    city: DEMO_ACCOUNTS.transporter.city,
  });

  const driverId = await ensureUser({
    ...DEMO_ACCOUNTS.driver,
    role: 'driver',
  });
  await supabase.from('driver_profiles').upsert(
    {
      user_id: driverId,
      full_name: DEMO_ACCOUNTS.driver.displayName,
      phone: DEMO_ACCOUNTS.driver.phone,
      license_number: DEMO_ACCOUNTS.driver.licenseNumber,
      license_type: 'HMV',
      experience_years: 7,
      vehicle_number: 'MP09HH8821',
      home_city: DEMO_ACCOUNTS.driver.city,
      emergency_contact: DEMO_ACCOUNTS.transporter.phone,
    },
    { onConflict: 'user_id' }
  );
  await syncUnifiedProfile({
    userId: driverId,
    uid: DEMO_ACCOUNTS.driver.uid,
    role: 'driver',
    fullName: DEMO_ACCOUNTS.driver.displayName,
    email: DEMO_ACCOUNTS.driver.email,
    phone: DEMO_ACCOUNTS.driver.phone,
    city: DEMO_ACCOUNTS.driver.city,
  });

  // Register 1 clean real truck & link the demo driver to the demo transporter (NO pre-generated shipments!)
  await supabase.from('trucks').upsert(
    {
      transporter_uid: DEMO_ACCOUNTS.transporter.uid,
      registration_number: 'MP09HH8821',
      truck_type: '32ft Multi-Axle Container',
      capacity_tons: 18,
      current_city: 'Indore',
      status: 'AVAILABLE',
      mileage_km_per_litre: 3.8,
    },
    { onConflict: 'registration_number' }
  );

  await supabase.from('drivers').upsert(
    {
      transporter_uid: DEMO_ACCOUNTS.transporter.uid,
      driver_uid: DEMO_ACCOUNTS.driver.uid,
      full_name: DEMO_ACCOUNTS.driver.displayName,
      phone: DEMO_ACCOUNTS.driver.phone,
      email: DEMO_ACCOUNTS.driver.email,
      license_number: DEMO_ACCOUNTS.driver.licenseNumber,
      experience_years: 7,
      home_city: 'Indore',
      status: 'AVAILABLE',
    },
    { onConflict: 'driver_uid' }
  );

  return {
    created,
    accounts: [
      {
        role: 'shipper',
        email: DEMO_ACCOUNTS.shipper.email,
        phone: DEMO_ACCOUNTS.shipper.phone,
        note: 'Creates Indore → Mumbai & Mumbai → Indore shipments',
      },
      {
        role: 'transporter',
        email: DEMO_ACCOUNTS.transporter.email,
        phone: DEMO_ACCOUNTS.transporter.phone,
        note: 'Fleet: MP09HH8821 (32ft Container, 18T) + Driver Vikram Singh',
      },
      {
        role: 'driver',
        email: DEMO_ACCOUNTS.driver.email,
        phone: DEMO_ACCOUNTS.driver.phone,
        note: 'Receives assigned jobs and updates live delivery progress',
      },
    ],
  };
}
