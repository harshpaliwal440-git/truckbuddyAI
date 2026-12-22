-- ============================================================================
-- TruckBuddy AI — Complete Relational Marketplace Schema (Supabase PostgreSQL)
-- Run this entire script ONCE in Supabase Dashboard → SQL Editor → New Query
-- Safe to re-run (uses IF NOT EXISTS / DROP POLICY IF EXISTS).
-- ============================================================================

-- 1. Existing auth/profile tables (preserved & ensured)
CREATE TABLE IF NOT EXISTS public.users (
  id BIGSERIAL PRIMARY KEY,
  uid TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT,
  password_hash TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'google',
  display_name TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  role TEXT CHECK (role IS NULL OR role IN ('shipper', 'transporter', 'driver')),
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi')),
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.driver_profiles (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  license_number TEXT NOT NULL DEFAULT '',
  license_type TEXT NOT NULL DEFAULT 'HMV',
  experience_years INTEGER NOT NULL DEFAULT 0,
  vehicle_number TEXT NOT NULL DEFAULT '',
  home_city TEXT NOT NULL DEFAULT '',
  emergency_contact TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.transporter_profiles (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  owner_name TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  fleet_size INTEGER NOT NULL DEFAULT 1,
  gstin TEXT NOT NULL DEFAULT '',
  permit_number TEXT NOT NULL DEFAULT '',
  operating_corridor TEXT NOT NULL DEFAULT '',
  base_city TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shipper_profiles (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  cargo_category TEXT NOT NULL DEFAULT '',
  dispatch_city TEXT NOT NULL DEFAULT '',
  membership_plan TEXT,
  rides_remaining INTEGER NOT NULL DEFAULT 5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Unified profiles mirror (requested relational table)
CREATE TABLE IF NOT EXISTS public.profiles (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  uid TEXT UNIQUE NOT NULL,
  role TEXT CHECK (role IS NULL OR role IN ('shipper', 'transporter', 'driver')),
  full_name TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Transporter-owned Trucks
CREATE TABLE IF NOT EXISTS public.trucks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transporter_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  registration_number TEXT NOT NULL,
  truck_type TEXT NOT NULL,
  capacity_tons NUMERIC(6,2) NOT NULL CHECK (capacity_tons > 0 AND capacity_tons <= 100),
  current_city TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'ASSIGNED', 'IN_TRANSIT', 'MAINTENANCE')),
  mileage_km_per_litre NUMERIC(5,2) NOT NULL DEFAULT 3.80,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (registration_number)
);
CREATE INDEX IF NOT EXISTS idx_trucks_transporter ON public.trucks(transporter_uid);
CREATE INDEX IF NOT EXISTS idx_trucks_status ON public.trucks(status);

-- 4. Transporter-managed Drivers (linked to real driver login accounts)
CREATE TABLE IF NOT EXISTS public.drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transporter_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  driver_uid TEXT UNIQUE NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  license_number TEXT NOT NULL DEFAULT '',
  experience_years INTEGER NOT NULL DEFAULT 1,
  home_city TEXT NOT NULL DEFAULT '',
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.80,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'ASSIGNED', 'IN_TRANSIT', 'OFF_DUTY')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_drivers_transporter ON public.drivers(transporter_uid);
CREATE INDEX IF NOT EXISTS idx_drivers_uid ON public.drivers(driver_uid);

-- 5. Marketplace Shipments
CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_code TEXT UNIQUE NOT NULL,
  shipper_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  shipper_name TEXT NOT NULL DEFAULT '',
  shipper_company TEXT NOT NULL DEFAULT '',
  shipper_phone TEXT NOT NULL DEFAULT '',
  transporter_uid TEXT REFERENCES public.users(uid) ON DELETE SET NULL,
  transporter_name TEXT NOT NULL DEFAULT '',
  driver_uid TEXT REFERENCES public.users(uid) ON DELETE SET NULL,
  driver_name TEXT NOT NULL DEFAULT '',
  truck_id UUID REFERENCES public.trucks(id) ON DELETE SET NULL,
  truck_registration TEXT NOT NULL DEFAULT '',
  pickup_city TEXT NOT NULL,
  pickup_address TEXT NOT NULL DEFAULT '',
  pickup_lat NUMERIC(9,6) NOT NULL DEFAULT 22.719600,
  pickup_lng NUMERIC(9,6) NOT NULL DEFAULT 75.857700,
  destination_city TEXT NOT NULL,
  destination_address TEXT NOT NULL DEFAULT '',
  destination_lat NUMERIC(9,6) NOT NULL DEFAULT 19.076000,
  destination_lng NUMERIC(9,6) NOT NULL DEFAULT 72.877700,
  goods_type TEXT NOT NULL,
  weight_tons NUMERIC(6,2) NOT NULL CHECK (weight_tons > 0 AND weight_tons <= 100),
  truck_type TEXT NOT NULL,
  budget_inr NUMERIC(12,2) NOT NULL CHECK (budget_inr > 0),
  pickup_date DATE NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    status IN (
      'PENDING',
      'ACCEPTED',
      'DRIVER_ASSIGNED',
      'DRIVER_ACCEPTED',
      'AT_PICKUP',
      'PICKED_UP',
      'IN_TRANSIT',
      'DELIVERED',
      'CANCELLED'
    )
  ),
  is_return_load BOOLEAN NOT NULL DEFAULT FALSE,
  parent_shipment_id UUID REFERENCES public.shipments(id) ON DELETE SET NULL,
  distance_km NUMERIC(8,2) NOT NULL DEFAULT 0,
  highway_tag TEXT NOT NULL DEFAULT 'NH Corridor',
  estimated_duration_hrs NUMERIC(6,2) NOT NULL DEFAULT 0,
  estimated_drive_hrs NUMERIC(6,2) NOT NULL DEFAULT 0,
  estimated_rest_hrs NUMERIC(6,2) NOT NULL DEFAULT 0,
  estimated_buffer_hrs NUMERIC(6,2) NOT NULL DEFAULT 0,
  estimated_pickup_at TIMESTAMPTZ,
  eta_at TIMESTAMPTZ,
  weather_condition TEXT NOT NULL DEFAULT 'Clear / Moderate',
  weather_risk TEXT NOT NULL DEFAULT 'LOW',
  recommended_route TEXT NOT NULL DEFAULT '',
  delivery_proof_note TEXT NOT NULL DEFAULT '',
  delivery_proof_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  rejected_by_transporters JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shipments_shipper ON public.shipments(shipper_uid);
CREATE INDEX IF NOT EXISTS idx_shipments_transporter ON public.shipments(transporter_uid);
CREATE INDEX IF NOT EXISTS idx_shipments_driver ON public.shipments(driver_uid);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON public.shipments(status);
CREATE INDEX IF NOT EXISTS idx_shipments_route ON public.shipments(LOWER(pickup_city), LOWER(destination_city));
CREATE INDEX IF NOT EXISTS idx_shipments_created ON public.shipments(created_at DESC);

-- 6. Assignments (prevents double-booking of active trucks & drivers)
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  transporter_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  truck_id UUID NOT NULL REFERENCES public.trucks(id) ON DELETE RESTRICT,
  driver_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ACCEPTED', 'COMPLETED', 'CANCELLED')),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assignments_shipment ON public.assignments(shipment_id);
CREATE INDEX IF NOT EXISTS idx_assignments_transporter ON public.assignments(transporter_uid);
-- Partial unique indexes guarantee a truck or driver cannot have two concurrent active deliveries
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_truck_assignment
  ON public.assignments(truck_id)
  WHERE status IN ('ACTIVE', 'ACCEPTED');
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_driver_assignment
  ON public.assignments(driver_uid)
  WHERE status IN ('ACTIVE', 'ACCEPTED');

-- 7. Shipment Status History (Immutable Lifecycle Audit Trail)
CREATE TABLE IF NOT EXISTS public.shipment_status_history (
  id BIGSERIAL PRIMARY KEY,
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by_uid TEXT NOT NULL,
  changed_by_role TEXT NOT NULL,
  changed_by_name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_history_shipment ON public.shipment_status_history(shipment_id, created_at ASC);

-- 8. AI Return Load Matches (Primary USP)
CREATE TABLE IF NOT EXISTS public.return_load_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outbound_shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  return_shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  transporter_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  truck_id UUID REFERENCES public.trucks(id) ON DELETE SET NULL,
  driver_uid TEXT REFERENCES public.users(uid) ON DELETE SET NULL,
  match_score INTEGER NOT NULL CHECK (match_score >= 0 AND match_score <= 100),
  compatibility_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  estimated_return_distance_km NUMERIC(8,2) NOT NULL DEFAULT 0,
  deadhead_km NUMERIC(8,2) NOT NULL DEFAULT 0,
  expected_earnings_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
  estimated_fuel_saved_litres NUMERIC(8,2) NOT NULL DEFAULT 0,
  estimated_co2_saved_kg NUMERIC(8,2) NOT NULL DEFAULT 0,
  match_reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ALERTED' CHECK (status IN ('ALERTED', 'ACCEPTED', 'REJECTED', 'COMPLETED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (outbound_shipment_id, return_shipment_id, transporter_uid)
);
CREATE INDEX IF NOT EXISTS idx_rlm_transporter ON public.return_load_matches(transporter_uid, status, match_score DESC);
CREATE INDEX IF NOT EXISTS idx_rlm_return_shipment ON public.return_load_matches(return_shipment_id);

-- 9. Real-Time Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  recipient_role TEXT NOT NULL CHECK (recipient_role IN ('shipper', 'transporter', 'driver')),
  type TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('HIGH', 'NORMAL')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  shipment_id UUID REFERENCES public.shipments(id) ON DELETE CASCADE,
  return_match_id UUID REFERENCES public.return_load_matches(id) ON DELETE CASCADE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_uid, is_read, created_at DESC);

-- ============================================================================
-- Permissions for service_role (server-side API routes enforce strict RBAC)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transporter_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipper_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trucks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_load_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Service role full access policies (explicit for clarity alongside bypassrls)
DROP POLICY IF EXISTS "service_role_all_profiles" ON public.profiles;
CREATE POLICY "service_role_all_profiles" ON public.profiles FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_trucks" ON public.trucks;
CREATE POLICY "service_role_all_trucks" ON public.trucks FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_drivers" ON public.drivers;
CREATE POLICY "service_role_all_drivers" ON public.drivers FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_shipments" ON public.shipments;
CREATE POLICY "service_role_all_shipments" ON public.shipments FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_assignments" ON public.assignments;
CREATE POLICY "service_role_all_assignments" ON public.assignments FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_history" ON public.shipment_status_history;
CREATE POLICY "service_role_all_history" ON public.shipment_status_history FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_rlm" ON public.return_load_matches;
CREATE POLICY "service_role_all_rlm" ON public.return_load_matches FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_notifications" ON public.notifications;
CREATE POLICY "service_role_all_notifications" ON public.notifications FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Scoped authenticated policies for direct Supabase Auth JWT clients
DROP POLICY IF EXISTS "users_read_own_profile" ON public.profiles;
CREATE POLICY "users_read_own_profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid()::text = uid);

DROP POLICY IF EXISTS "shipments_scoped_select" ON public.shipments;
CREATE POLICY "shipments_scoped_select" ON public.shipments FOR SELECT TO authenticated
  USING (
    auth.uid()::text = shipper_uid
    OR auth.uid()::text = transporter_uid
    OR auth.uid()::text = driver_uid
    OR status = 'PENDING'
  );

DROP POLICY IF EXISTS "trucks_transporter_select" ON public.trucks;
CREATE POLICY "trucks_transporter_select" ON public.trucks FOR SELECT TO authenticated
  USING (auth.uid()::text = transporter_uid);

DROP POLICY IF EXISTS "drivers_scoped_select" ON public.drivers;
CREATE POLICY "drivers_scoped_select" ON public.drivers FOR SELECT TO authenticated
  USING (auth.uid()::text = transporter_uid OR auth.uid()::text = driver_uid);

DROP POLICY IF EXISTS "notifications_recipient_select" ON public.notifications;
CREATE POLICY "notifications_recipient_select" ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid()::text = recipient_uid);

DROP POLICY IF EXISTS "rlm_transporter_select" ON public.return_load_matches;
CREATE POLICY "rlm_transporter_select" ON public.return_load_matches FOR SELECT TO authenticated
  USING (auth.uid()::text = transporter_uid);

-- ============================================================================
-- Enable Supabase Realtime Publication on Marketplace Tables
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'shipments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.shipments;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'assignments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.assignments;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'return_load_matches'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.return_load_matches;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'shipment_status_history'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.shipment_status_history;
  END IF;
END $$;
