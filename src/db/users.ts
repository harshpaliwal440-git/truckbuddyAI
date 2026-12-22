import crypto from 'node:crypto';
import {
  getSupabaseAdmin,
  SupabaseConfigError,
  isSupabaseConfigError,
} from '../lib/supabase-admin.ts';
import { hashPassword, verifyPassword } from '../lib/auth-server.ts';

export { SupabaseConfigError, isSupabaseConfigError };

export class RoleLockedError extends Error {
  constructor(message = 'Your account role is permanently locked and cannot be switched.') {
    super(message);
    this.name = 'RoleLockedError';
  }
}

export function isRoleLockedError(err: unknown): err is Error {
  return err instanceof Error && err.name === 'RoleLockedError';
}

export class AccountProviderMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccountProviderMismatchError';
  }
}

export function isAccountProviderMismatchError(err: unknown): err is Error {
  return err instanceof Error && err.name === 'AccountProviderMismatchError';
}

export type AppRole = 'driver' | 'transporter' | 'shipper';

export interface SanitizedUser {
  id: number;
  uid: string;
  email: string;
  phone: string | null;
  authProvider: string;
  displayName: string;
  photoUrl: string | null;
  role: AppRole | null;
  preferredLanguage: 'en' | 'hi';
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DriverProfileRecord {
  id: number;
  userId: number;
  fullName: string;
  phone: string;
  licenseNumber: string;
  licenseType: string;
  experienceYears: number;
  vehicleNumber: string;
  homeCity: string;
  emergencyContact: string;
  updatedAt: string;
}

export interface TransporterProfileRecord {
  id: number;
  userId: number;
  ownerName: string;
  companyName: string;
  phone: string;
  fleetSize: number;
  gstin: string;
  permitNumber: string;
  operatingCorridor: string;
  baseCity: string;
  updatedAt: string;
}

export interface ShipperProfileRecord {
  id: number;
  userId: number;
  fullName: string;
  companyName: string;
  phone: string;
  gstin: string;
  cargoCategory: string;
  dispatchCity: string;
  membershipPlan: 'STANDARD' | 'PREMIUM' | 'GOLD' | null;
  ridesRemaining: number;
  updatedAt: string;
}

interface RawUserRow {
  id: number;
  uid: string;
  email: string;
  phone: string | null;
  auth_provider: string;
  display_name: string;
  photo_url: string | null;
  role: string | null;
  preferred_language: string;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

interface RawDriverRow {
  id: number;
  user_id: number;
  full_name: string;
  phone: string;
  license_number: string;
  license_type: string;
  experience_years: number;
  vehicle_number: string;
  home_city: string;
  emergency_contact: string;
  updated_at: string;
}

interface RawTransporterRow {
  id: number;
  user_id: number;
  owner_name: string;
  company_name: string;
  phone: string;
  fleet_size: number;
  gstin: string;
  permit_number: string;
  operating_corridor: string;
  base_city: string;
  updated_at: string;
}

interface RawShipperRow {
  id: number;
  user_id: number;
  full_name: string;
  company_name: string;
  phone: string;
  gstin: string;
  cargo_category: string;
  dispatch_city: string;
  membership_plan: string | null;
  rides_remaining: number;
  updated_at: string;
}

const SAFE_USER_COLUMNS =
  'id, uid, email, phone, auth_provider, display_name, photo_url, role, preferred_language, onboarding_completed, created_at, updated_at';

function mapUserRow(row: RawUserRow): SanitizedUser {
  const validRole =
    row.role === 'driver' || row.role === 'transporter' || row.role === 'shipper'
      ? row.role
      : null;
  const lang = row.preferred_language === 'hi' ? 'hi' : 'en';
  return {
    id: row.id,
    uid: row.uid,
    email: row.email ?? '',
    phone: row.phone ?? null,
    authProvider: row.auth_provider || 'google',
    displayName: row.display_name ?? '',
    photoUrl: row.photo_url ?? null,
    role: validRole,
    preferredLanguage: lang,
    onboardingCompleted: Boolean(row.onboarding_completed),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDriverRow(row: RawDriverRow): DriverProfileRecord {
  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    phone: row.phone,
    licenseNumber: row.license_number,
    licenseType: row.license_type,
    experienceYears: row.experience_years,
    vehicleNumber: row.vehicle_number,
    homeCity: row.home_city,
    emergencyContact: row.emergency_contact,
    updatedAt: row.updated_at,
  };
}

function mapTransporterRow(row: RawTransporterRow): TransporterProfileRecord {
  return {
    id: row.id,
    userId: row.user_id,
    ownerName: row.owner_name,
    companyName: row.company_name,
    phone: row.phone,
    fleetSize: row.fleet_size,
    gstin: row.gstin,
    permitNumber: row.permit_number,
    operatingCorridor: row.operating_corridor,
    baseCity: row.base_city,
    updatedAt: row.updated_at,
  };
}

function mapShipperRow(row: RawShipperRow): ShipperProfileRecord {
  const plan =
    row.membership_plan === 'STANDARD' ||
    row.membership_plan === 'PREMIUM' ||
    row.membership_plan === 'GOLD'
      ? row.membership_plan
      : null;
  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    companyName: row.company_name,
    phone: row.phone,
    gstin: row.gstin ?? '',
    cargoCategory: row.cargo_category,
    dispatchCity: row.dispatch_city,
    membershipPlan: plan,
    ridesRemaining: row.rides_remaining ?? 0,
    updatedAt: row.updated_at,
  };
}

function rethrowDbError(context: string, error: unknown): never {
  if (
    isSupabaseConfigError(error) ||
    isRoleLockedError(error) ||
    isAccountProviderMismatchError(error)
  ) {
    throw error;
  }
  if (error && typeof error === 'object') {
    const errObj = error as { code?: unknown; message?: unknown; status?: unknown };
    const code = typeof errObj.code === 'string' ? errObj.code : '';
    const msg = typeof errObj.message === 'string' ? errObj.message : '';
    const lower = msg.toLowerCase();
    if (
      code === 'PGRST205' ||
      code === '42P01' ||
      msg.includes('schema cache') ||
      msg.includes('does not exist')
    ) {
      throw new SupabaseConfigError(
        'Supabase tables were not found. Please run the 4-table SQL script in your Supabase SQL Editor.'
      );
    }
    if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
      if (lower.includes('permission denied')) {
        throw new SupabaseConfigError(
          `Supabase Postgres returned permission denied (${msg}). Run "GRANT USAGE ON SCHEMA public TO service_role; GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role; GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;" in Supabase SQL Editor and ensure SUPABASE_SERVICE_ROLE_KEY is your service_role / sb_secret_ key.`
        );
      }
      throw new SupabaseConfigError(
        `Supabase RLS blocked the operation (${msg}). Ensure SUPABASE_SERVICE_ROLE_KEY is your service_role / sb_secret_ key from Project Settings → API Keys.`
      );
    }
    if (lower.includes('invalid api key')) {
      throw new SupabaseConfigError(
        'Supabase returned Invalid API key. Please check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in AI Studio Secrets.'
      );
    }
    if (lower.includes('jwt')) {
      throw new SupabaseConfigError(
        'Supabase returned a JWT key validation error. Verify SUPABASE_SERVICE_ROLE_KEY is a valid service_role or sb_secret key (not a database password).'
      );
    }
    if (
      lower.includes('fetch failed') ||
      lower.includes('unexpected token') ||
      lower.includes('enotfound') ||
      lower.includes('econnrefused')
    ) {
      throw new SupabaseConfigError(
        'Unable to reach the Supabase API. Please verify SUPABASE_URL is your https://<project-id>.supabase.co URL in AI Studio Secrets.'
      );
    }
  }
  console.error(`${context}:`, error);
  throw new Error('Database query failed. Please try again later.', {
    cause: error,
  });
}

export function normalizePhoneNumber(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /[a-zA-Z]/.test(trimmed)) return null;
  const stripped = trimmed.replace(/[\s\-().]/g, '');
  if (/^[6-9]\d{9}$/.test(stripped)) {
    return `+91${stripped}`;
  }
  if (/^0[6-9]\d{9}$/.test(stripped)) {
    return `+91${stripped.slice(1)}`;
  }
  if (/^91[6-9]\d{9}$/.test(stripped)) {
    return `+${stripped}`;
  }
  if (/^\+91[6-9]\d{9}$/.test(stripped)) {
    return stripped;
  }
  return null;
}

export function normalizeEmailAddress(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 180) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return null;
  return trimmed;
}

export interface DriverProfileInput {
  fullName: string;
  phone: string;
  licenseNumber: string;
  licenseType: string;
  experienceYears: number;
  vehicleNumber: string;
  homeCity: string;
  emergencyContact: string;
}

export interface TransporterProfileInput {
  ownerName: string;
  companyName: string;
  phone: string;
  fleetSize: number;
  gstin: string;
  permitNumber: string;
  operatingCorridor: string;
  baseCity: string;
}

export interface ShipperProfileInput {
  fullName: string;
  companyName: string;
  phone: string;
  gstin?: string;
  cargoCategory: string;
  dispatchCity: string;
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  photoUrl?: string | null,
  phone?: string | null,
  authProvider?: 'google' | 'email' | 'phone'
): Promise<SanitizedUser> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchError } = await supabase
      .from('users')
      .select(SAFE_USER_COLUMNS)
      .eq('uid', uid)
      .maybeSingle();

    if (fetchError) throw fetchError;

    const nowIso = new Date().toISOString();

    if (existing) {
      const current = existing as RawUserRow;
      const { data: updated, error: updateError } = await supabase
        .from('users')
        .update({
          email: email || current.email,
          phone: phone ?? current.phone,
          photo_url: photoUrl ?? current.photo_url,
          updated_at: nowIso,
        })
        .eq('uid', uid)
        .select(SAFE_USER_COLUMNS)
        .single();

      if (updateError) throw updateError;
      return mapUserRow(updated as RawUserRow);
    }

    const { data: inserted, error: insertError } = await supabase
      .from('users')
      .upsert(
        {
          uid,
          email: email || '',
          phone: phone ?? null,
          auth_provider: authProvider || 'google',
          display_name: displayName || '',
          photo_url: photoUrl || null,
          role: null,
          preferred_language: 'en',
          onboarding_completed: false,
          created_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: 'uid' }
      )
      .select(SAFE_USER_COLUMNS)
      .single();

    if (insertError) throw insertError;
    return mapUserRow(inserted as RawUserRow);
  } catch (error) {
    rethrowDbError('Supabase user upsert failed', error);
  }
}

export async function registerLocalUser(input: {
  method: 'email' | 'phone';
  identifier: string;
  password: string;
  displayName?: string;
}): Promise<
  | { ok: true; uid: string }
  | { ok: false; code: 'CONFLICT' | 'INVALID'; message: string }
> {
  try {
    const supabase = getSupabaseAdmin();
    const passwordHash = hashPassword(input.password);
    const cleanName = (input.displayName || '').trim().slice(0, 100);
    const nowIso = new Date().toISOString();

    if (input.method === 'email') {
      const normalizedEmail = normalizeEmailAddress(input.identifier);
      if (!normalizedEmail) {
        return {
          ok: false,
          code: 'INVALID',
          message: 'Please enter a valid Gmail or email address.',
        };
      }

      const { data: existing, error: lookupError } = await supabase
        .from('users')
        .select('id, auth_provider')
        .eq('email', normalizedEmail)
        .in('auth_provider', ['email', 'google'])
        .limit(1)
        .maybeSingle();

      if (lookupError) throw lookupError;

      if (existing) {
        if (existing.auth_provider === 'google') {
          return {
            ok: false,
            code: 'CONFLICT',
            message:
              'This Gmail is already registered with Google Sign-In. Please click "Continue with Google".',
          };
        }
        return {
          ok: false,
          code: 'CONFLICT',
          message: 'An account with this email already exists. Please sign in.',
        };
      }

      const uid = `email:${crypto.randomUUID()}`;
      const { error: insertError } = await supabase.from('users').insert({
        uid,
        email: normalizedEmail,
        phone: null,
        auth_provider: 'email',
        password_hash: passwordHash,
        display_name: cleanName || normalizedEmail.split('@')[0] || '',
        photo_url: null,
        role: null,
        preferred_language: 'en',
        onboarding_completed: false,
        created_at: nowIso,
        updated_at: nowIso,
      });

      if (insertError) {
        if (insertError.code === '23505') {
          return {
            ok: false,
            code: 'CONFLICT',
            message: 'An account with this email already exists. Please sign in.',
          };
        }
        throw insertError;
      }
      return { ok: true, uid };
    }

    const normalizedPhone = normalizePhoneNumber(input.identifier);
    if (!normalizedPhone) {
      return {
        ok: false,
        code: 'INVALID',
        message: 'Please enter a valid 10-digit Indian mobile number.',
      };
    }

    const { data: existing, error: lookupError } = await supabase
      .from('users')
      .select('id')
      .eq('phone', normalizedPhone)
      .eq('auth_provider', 'phone')
      .maybeSingle();

    if (lookupError) throw lookupError;

    if (existing) {
      return {
        ok: false,
        code: 'CONFLICT',
        message:
          'An account with this mobile number already exists. Please sign in.',
      };
    }

    const uid = `phone:${crypto.randomUUID()}`;
    const { error: insertError } = await supabase.from('users').insert({
      uid,
      email: '',
      phone: normalizedPhone,
      auth_provider: 'phone',
      password_hash: passwordHash,
      display_name: cleanName,
      photo_url: null,
      role: null,
      preferred_language: 'en',
      onboarding_completed: false,
      created_at: nowIso,
      updated_at: nowIso,
    });

    if (insertError) {
      if (insertError.code === '23505') {
        return {
          ok: false,
          code: 'CONFLICT',
          message:
            'An account with this mobile number already exists. Please sign in.',
        };
      }
      throw insertError;
    }
    return { ok: true, uid };
  } catch (error) {
    rethrowDbError('Failed to register Supabase user', error);
  }
}

export async function authenticateLocalUser(input: {
  method: 'email' | 'phone';
  identifier: string;
  password: string;
}): Promise<string | null> {
  try {
    const supabase = getSupabaseAdmin();

    if (input.method === 'email') {
      const normalizedEmail = normalizeEmailAddress(input.identifier);
      if (!normalizedEmail) return null;

      const { data: user, error } = await supabase
        .from('users')
        .select('uid, password_hash')
        .eq('email', normalizedEmail)
        .eq('auth_provider', 'email')
        .maybeSingle();

      if (error) throw error;
      if (!user) {
        const { data: googleUser } = await supabase
          .from('users')
          .select('id')
          .eq('email', normalizedEmail)
          .eq('auth_provider', 'google')
          .maybeSingle();
        if (googleUser) {
          throw new AccountProviderMismatchError(
            'This Gmail account uses Google Sign-In. Please click "Continue with Google".'
          );
        }
        return null;
      }
      if (!user.password_hash) return null;
      if (!verifyPassword(input.password, user.password_hash)) return null;
      return user.uid;
    }

    const normalizedPhone = normalizePhoneNumber(input.identifier);
    if (!normalizedPhone) return null;

    const { data: user, error } = await supabase
      .from('users')
      .select('uid, password_hash')
      .eq('phone', normalizedPhone)
      .eq('auth_provider', 'phone')
      .maybeSingle();

    if (error) throw error;
    if (!user || !user.password_hash) return null;
    if (!verifyPassword(input.password, user.password_hash)) return null;
    return user.uid;
  } catch (error) {
    rethrowDbError('Failed to authenticate Supabase user', error);
  }
}

export async function getUserWithProfile(uid: string) {
  try {
    const supabase = getSupabaseAdmin();
    const { data: userRow, error: userError } = await supabase
      .from('users')
      .select(SAFE_USER_COLUMNS)
      .eq('uid', uid)
      .maybeSingle();

    if (userError) throw userError;
    if (!userRow) return null;

    const user = mapUserRow(userRow as RawUserRow);

    const [driverRes, transporterRes, shipperRes] = await Promise.all([
      supabase
        .from('driver_profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('transporter_profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('shipper_profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    if (driverRes.error) throw driverRes.error;
    if (transporterRes.error) throw transporterRes.error;
    if (shipperRes.error) throw shipperRes.error;

    return {
      user,
      driverProfile: driverRes.data
        ? mapDriverRow(driverRes.data as RawDriverRow)
        : null,
      transporterProfile: transporterRes.data
        ? mapTransporterRow(transporterRes.data as RawTransporterRow)
        : null,
      shipperProfile: shipperRes.data
        ? mapShipperRow(shipperRes.data as RawShipperRow)
        : null,
    };
  } catch (error) {
    rethrowDbError('Failed to fetch user with profile from Supabase', error);
  }
}

export async function setUserRole(
  uid: string,
  role: AppRole | null,
  preferredLanguage?: 'en' | 'hi'
) {
  try {
    const supabase = getSupabaseAdmin();
    const { data: existing, error: userError } = await supabase
      .from('users')
      .select('id, role, onboarding_completed')
      .eq('uid', uid)
      .maybeSingle();

    if (userError) throw userError;
    if (!existing) {
      throw new Error('User record not found.');
    }

    if (existing.role && existing.role !== role) {
      throw new RoleLockedError(
        'Your account role is permanently locked and cannot be switched.'
      );
    }
    if (role === null) {
      throw new RoleLockedError(
        'Role cannot be cleared once assigned to your account.'
      );
    }

    let hasRoleProfile = false;
    if (role === 'driver') {
      const { data: p, error } = await supabase
        .from('driver_profiles')
        .select('id')
        .eq('user_id', existing.id)
        .maybeSingle();
      if (error) throw error;
      hasRoleProfile = Boolean(p);
    } else if (role === 'transporter') {
      const { data: p, error } = await supabase
        .from('transporter_profiles')
        .select('id')
        .eq('user_id', existing.id)
        .maybeSingle();
      if (error) throw error;
      hasRoleProfile = Boolean(p);
    } else if (role === 'shipper') {
      const { data: p, error } = await supabase
        .from('shipper_profiles')
        .select('id')
        .eq('user_id', existing.id)
        .maybeSingle();
      if (error) throw error;
      hasRoleProfile = Boolean(p);
    }

    const updatePayload: {
      role: string | null;
      onboarding_completed: boolean;
      updated_at: string;
      preferred_language?: string;
    } = {
      role,
      onboarding_completed: role ? hasRoleProfile : false,
      updated_at: new Date().toISOString(),
    };

    if (preferredLanguage) {
      updatePayload.preferred_language = preferredLanguage;
    }

    const { error: updateError } = await supabase
      .from('users')
      .update(updatePayload)
      .eq('uid', uid);

    if (updateError) throw updateError;
    return await getUserWithProfile(uid);
  } catch (error) {
    rethrowDbError('Failed to update user role in Supabase', error);
  }
}

export async function updateUserLanguage(
  uid: string,
  preferredLanguage: 'en' | 'hi'
) {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('users')
      .update({
        preferred_language: preferredLanguage,
        updated_at: new Date().toISOString(),
      })
      .eq('uid', uid)
      .select(SAFE_USER_COLUMNS)
      .maybeSingle();

    if (error) throw error;
    return data ? mapUserRow(data as RawUserRow) : null;
  } catch (error) {
    rethrowDbError('Failed to update user language in Supabase', error);
  }
}

export async function saveDriverOnboarding(
  uid: string,
  input: DriverProfileInput
) {
  try {
    const supabase = getSupabaseAdmin();
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, phone, role')
      .eq('uid', uid)
      .maybeSingle();

    if (userError) throw userError;
    if (!user) {
      throw new Error('User record not found.');
    }
    if (user.role && user.role !== 'driver') {
      throw new RoleLockedError(
        'Your account role is permanently locked and cannot be changed to Driver.'
      );
    }

    const nowIso = new Date().toISOString();
    const { error: upsertError } = await supabase
      .from('driver_profiles')
      .upsert(
        {
          user_id: user.id,
          full_name: input.fullName,
          phone: input.phone,
          license_number: input.licenseNumber,
          license_type: input.licenseType,
          experience_years: input.experienceYears,
          vehicle_number: input.vehicleNumber,
          home_city: input.homeCity,
          emergency_contact: input.emergencyContact,
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      );

    if (upsertError) throw upsertError;

    const { error: updateError } = await supabase
      .from('users')
      .update({
        role: 'driver',
        display_name: input.fullName,
        phone: user.phone || input.phone,
        onboarding_completed: true,
        updated_at: nowIso,
      })
      .eq('id', user.id);

    if (updateError) throw updateError;
    return await getUserWithProfile(uid);
  } catch (error) {
    rethrowDbError('Failed to save driver profile in Supabase', error);
  }
}

export async function saveTransporterOnboarding(
  uid: string,
  input: TransporterProfileInput
) {
  try {
    const supabase = getSupabaseAdmin();
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, phone, role')
      .eq('uid', uid)
      .maybeSingle();

    if (userError) throw userError;
    if (!user) {
      throw new Error('User record not found.');
    }
    if (user.role && user.role !== 'transporter') {
      throw new RoleLockedError(
        'Your account role is permanently locked and cannot be changed to Transporter.'
      );
    }

    const nowIso = new Date().toISOString();
    const { error: upsertError } = await supabase
      .from('transporter_profiles')
      .upsert(
        {
          user_id: user.id,
          owner_name: input.ownerName,
          company_name: input.companyName,
          phone: input.phone,
          fleet_size: input.fleetSize,
          gstin: input.gstin,
          permit_number: input.permitNumber,
          operating_corridor: input.operatingCorridor,
          base_city: input.baseCity,
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      );

    if (upsertError) throw upsertError;

    const { error: updateError } = await supabase
      .from('users')
      .update({
        role: 'transporter',
        display_name: input.ownerName,
        phone: user.phone || input.phone,
        onboarding_completed: true,
        updated_at: nowIso,
      })
      .eq('id', user.id);

    if (updateError) throw updateError;
    return await getUserWithProfile(uid);
  } catch (error) {
    rethrowDbError('Failed to save transporter profile in Supabase', error);
  }
}

export async function saveShipperOnboarding(
  uid: string,
  input: ShipperProfileInput
) {
  try {
    const supabase = getSupabaseAdmin();
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, phone, role')
      .eq('uid', uid)
      .maybeSingle();

    if (userError) throw userError;
    if (!user) {
      throw new Error('User record not found.');
    }
    if (user.role && user.role !== 'shipper') {
      throw new RoleLockedError(
        'Your account role is permanently locked and cannot be changed to Shipper.'
      );
    }

    const nowIso = new Date().toISOString();
    const { error: upsertError } = await supabase
      .from('shipper_profiles')
      .upsert(
        {
          user_id: user.id,
          full_name: input.fullName,
          company_name: input.companyName,
          phone: input.phone,
          gstin: input.gstin ?? '',
          cargo_category: input.cargoCategory,
          dispatch_city: input.dispatchCity,
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      );

    if (upsertError) throw upsertError;

    const { error: updateError } = await supabase
      .from('users')
      .update({
        role: 'shipper',
        display_name: input.fullName,
        phone: user.phone || input.phone,
        onboarding_completed: true,
        updated_at: nowIso,
      })
      .eq('id', user.id);

    if (updateError) throw updateError;
    return await getUserWithProfile(uid);
  } catch (error) {
    rethrowDbError('Failed to save shipper profile in Supabase', error);
  }
}

export async function updateShipperMembership(
  uid: string,
  plan: 'STANDARD' | 'PREMIUM' | 'GOLD',
  ridesRemaining: number
) {
  try {
    const supabase = getSupabaseAdmin();
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, role')
      .eq('uid', uid)
      .maybeSingle();

    if (userError) throw userError;
    if (!user) {
      throw new Error('User record not found.');
    }
    if (user.role !== 'shipper') {
      throw new RoleLockedError(
        'Only Shipper accounts can update Shipper membership plans.'
      );
    }

    const { error: updateError } = await supabase
      .from('shipper_profiles')
      .update({
        membership_plan: plan,
        rides_remaining: ridesRemaining,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', user.id);

    if (updateError) throw updateError;
    return await getUserWithProfile(uid);
  } catch (error) {
    rethrowDbError('Failed to update shipper membership in Supabase', error);
  }
}
