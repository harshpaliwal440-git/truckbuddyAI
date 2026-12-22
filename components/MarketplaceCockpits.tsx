'use client';

import React, { useMemo, useState } from 'react';
import {
  Truck,
  Package,
  PackagePlus,
  MapPin,
  Sparkles,
  CheckCircle2,
  Bell,
  User,
  Leaf,
  Search,
  Filter,
  LogOut,
  Edit3,
  Globe,
  ShieldCheck,
  Users,
  Plus,
  ArrowRight,
  Clock,
  AlertTriangle,
  XCircle,
  Loader2,
  Phone,
  IndianRupee,
  ClipboardCheck,
  CloudRain,
  Navigation,
} from 'lucide-react';
import {
  DRIVER_NEXT_STATUS,
  GOODS_TYPES,
  TRUCK_TYPES,
  canCancelShipment,
  type ShipmentStatus,
} from '@/lib/logistics-engine.ts';
import type {
  MarketplaceDriver,
  MarketplaceNotification,
  MarketplaceShipment,
  MarketplaceTruck,
  ReturnLoadMatchRecord,
  SustainabilitySummary,
} from '@/lib/marketplace-types.ts';
import {
  allowDigitsKeyDown,
  sanitizeAlphaNumDash,
  sanitizeBoundedIntString,
  sanitizeCompanyText,
  sanitizeEmail,
  sanitizeIndianPhone,
  sanitizeLettersOnly,
} from '@/lib/validators.ts';
import {
  EtaBreakdownCard,
  NotificationCenterPanel,
  ReturnLoadAlertBanner,
  ShipmentTimeline,
  StatusBadge,
  SustainabilityPanel,
} from '@/components/MarketplaceShared';
import { authFetch } from '@/src/lib/firebase.ts';
import type {
  DbDriverProfile,
  DbShipperProfile,
  DbTransporterProfile,
} from '@/components/AuthOnboardingFlow';

export type MarketplaceTab =
  | 'HOME'
  | 'CREATE'
  | 'LIST'
  | 'RETURN_LOADS'
  | 'FLEET'
  | 'ALERTS'
  | 'IMPACT'
  | 'PROFILE';

interface CommonCockpitProps {
  tab: MarketplaceTab;
  onTabChange: (t: MarketplaceTab) => void;
  shipments: MarketplaceShipment[];
  notifications: MarketplaceNotification[];
  unreadCount: number;
  sustainability: SustainabilitySummary | null;
  realtimeMode: 'realtime' | 'sync' | 'off';
  schemaError: string | null;
  userEmail: string;
  userDisplayName: string;
  onRefreshAll: () => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onNotifyToast: (title: string, detail: string) => void;
  onOpenLanguageModal: () => void;
  onEditProfile: () => void;
  onSignOut: () => void;
}

function SchemaWarningBanner({ message }: { message: string }) {
  return (
    <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-900 space-y-1.5">
      <div className="font-bold flex items-center gap-1.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>Supabase Marketplace Setup Required</span>
      </div>
      <p className="text-[11px] leading-relaxed">{message}</p>
    </div>
  );
}

function WeatherRouteInsightButton({
  shipment,
  onNotifyToast,
}: {
  shipment: MarketplaceShipment;
  onNotifyToast: (title: string, detail: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [insight, setInsight] = useState<string | null>(null);

  async function checkWeatherRoute() {
    setLoading(true);
    try {
      const res = await fetch('/api/weather-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { lat: shipment.pickupLat, lng: shipment.pickupLng },
          destination: { lat: shipment.destinationLat, lng: shipment.destinationLng },
          checkpoints: [
            {
              id: 'origin',
              name: shipment.pickupCity,
              highway: shipment.highwayTag,
              kmMark: 0,
              lat: shipment.pickupLat,
              lng: shipment.pickupLng,
              tempC: 29,
              condition: 'Clear',
              precipProb: 10,
              rainMmPerHr: 0,
              windKmh: 12,
              visibilityKm: 10,
              floodRisk: 'LOW',
              roadAdvisory: 'Origin check',
            },
            {
              id: 'dest',
              name: shipment.destinationCity,
              highway: shipment.highwayTag,
              kmMark: shipment.distanceKm,
              lat: shipment.destinationLat,
              lng: shipment.destinationLng,
              tempC: 28,
              condition: 'Clear',
              precipProb: 15,
              rainMmPerHr: 0,
              windKmh: 14,
              visibilityKm: 10,
              floodRisk: 'LOW',
              roadAdvisory: 'Destination check',
            },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          checkpoints?: Array<{
            name: string;
            tempC: number;
            condition: string;
            precipProb: number;
            floodRisk: string;
          }>;
        };
        const summary = (data.checkpoints || [])
          .map((c) => `${c.name}: ${c.tempC}°C ${c.condition} (${c.precipProb}% rain, ${c.floodRisk} flood risk)`)
          .join(' · ');
        setInsight(summary || `Route via ${shipment.highwayTag} looks clear.`);
      } else {
        onNotifyToast('Weather check unavailable', 'Using baseline highway estimate.');
      }
    } catch {
      onNotifyToast('Network issue', 'Could not reach weather route service.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={loading}
        onClick={() => void checkWeatherRoute()}
        className="w-full min-h-[34px] rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <CloudRain className="w-3.5 h-3.5 text-sky-700" />
        )}
        <span>{loading ? 'Checking AI Weather & Route...' : 'Check Weather & Safer Route'}</span>
      </button>
      {insight && (
        <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 p-2.5 text-[11px] text-sky-950 flex items-start gap-1.5">
          <Navigation className="w-3.5 h-3.5 text-sky-700 shrink-0 mt-0.5" />
          <span>{insight}</span>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   1. SHIPPER COCKPIT (Real Supabase Shipments + ETA + Lifecycle + Cancel)
   ============================================================================ */
export function ShipperMarketplaceView(
  props: CommonCockpitProps & { shipperProfile: DbShipperProfile | null }
) {
  const {
    tab,
    onTabChange,
    shipments,
    notifications,
    unreadCount,
    sustainability,
    schemaError,
    userEmail,
    userDisplayName,
    shipperProfile,
    onRefreshAll,
    onMarkRead,
    onMarkAllRead,
    onNotifyToast,
    onOpenLanguageModal,
    onEditProfile,
    onSignOut,
  } = props;

  const today = new Date().toISOString().slice(0, 10);
  const [pickupCity, setPickupCity] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [destinationCity, setDestinationCity] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [goodsType, setGoodsType] = useState<string>(GOODS_TYPES[0]);
  const [truckType, setTruckType] = useState<string>(TRUCK_TYPES[0]);
  const [weightTons, setWeightTons] = useState('');
  const [budgetInr, setBudgetInr] = useState('');
  const [pickupDate, setPickupDate] = useState(today);
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const activeCount = shipments.filter(
    (s) => s.status !== 'DELIVERED' && s.status !== 'CANCELLED'
  ).length;
  const deliveredCount = shipments.filter((s) => s.status === 'DELIVERED').length;

  async function handleCreateShipment(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const w = Number(weightTons);
    const b = Number(budgetInr);

    if (pickupCity.trim().length < 2 || destinationCity.trim().length < 2) {
      setFormError('Enter valid pickup and destination cities.');
      return;
    }
    if (pickupCity.trim().toLowerCase() === destinationCity.trim().toLowerCase()) {
      setFormError('Pickup and destination cities must be different.');
      return;
    }
    if (!Number.isFinite(w) || w <= 0 || w > 100) {
      setFormError('Weight must be between 1 and 100 tons.');
      return;
    }
    if (!Number.isFinite(b) || b < 500 || b > 5000000) {
      setFormError('Budget must be between ₹500 and ₹50,00,000.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/shipments', {
        method: 'POST',
        body: JSON.stringify({
          pickupCity: pickupCity.trim(),
          pickupAddress: pickupAddress.trim(),
          destinationCity: destinationCity.trim(),
          destinationAddress: destinationAddress.trim(),
          goodsType,
          truckType,
          weightTons: w,
          budgetInr: b,
          pickupDate,
          instructions: instructions.trim(),
          shipperCompany: shipperProfile?.companyName || userDisplayName,
          shipperPhone: shipperProfile?.phone || '',
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        shipment?: MarketplaceShipment;
        returnMatchesCreated?: number;
      };
      if (!res.ok) {
        setFormError(data.error || 'Failed to create shipment.');
        return;
      }

      onNotifyToast(
        `Shipment Created: ${data.shipment?.shipmentCode || 'Live'}`,
        data.returnMatchesCreated && data.returnMatchesCreated > 0
          ? `Published to marketplace & triggered ${data.returnMatchesCreated} AI return-load match alert(s)!`
          : 'Published live to the transporter marketplace.'
      );
      setPickupCity('');
      setPickupAddress('');
      setDestinationCity('');
      setDestinationAddress('');
      setWeightTons('');
      setBudgetInr('');
      setInstructions('');
      await onRefreshAll();
      if (data.shipment?.id) setExpandedId(data.shipment.id);
      onTabChange('LIST');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelShipment(id: string) {
    setCancellingId(id);
    try {
      const res = await authFetch(`/api/shipments/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by shipper from dashboard.' }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotifyToast('Unable to cancel', data.error || 'Cancellation failed.');
        return;
      }
      setCancelConfirmId(null);
      onNotifyToast('Shipment Cancelled', 'The marketplace has been updated.');
      await onRefreshAll();
    } catch {
      onNotifyToast('Error', 'Could not cancel shipment.');
    } finally {
      setCancellingId(null);
    }
  }

  if (tab === 'CREATE') {
    return (
      <div className="space-y-4">
        {schemaError && <SchemaWarningBanner message={schemaError} />}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-2xs">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[10px] font-mono font-bold">
              CREATE SHIPMENT
            </span>
            <h2 className="text-base font-extrabold text-slate-900 mt-1.5">
              Post a Live Marketplace Load
            </h2>
            <p className="text-[11px] text-slate-500">
              Saved permanently in Supabase and automatically checked for AI return-load matches.
            </p>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {formError}
            </div>
          )}

          <form onSubmit={(e) => void handleCreateShipment(e)} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Pickup City *
                </label>
                <input
                  required
                  value={pickupCity}
                  onChange={(e) => setPickupCity(sanitizeLettersOnly(e.target.value, 50))}
                  placeholder="e.g. Indore"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Destination City *
                </label>
                <input
                  required
                  value={destinationCity}
                  onChange={(e) => setDestinationCity(sanitizeLettersOnly(e.target.value, 50))}
                  placeholder="e.g. Mumbai"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Complete Pickup Address
              </label>
              <input
                value={pickupAddress}
                onChange={(e) => setPickupAddress(sanitizeCompanyText(e.target.value, 160))}
                placeholder="Warehouse / Industrial Area, Plot No., Landmark"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Complete Destination Address
              </label>
              <input
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(sanitizeCompanyText(e.target.value, 160))}
                placeholder="Delivery Hub / Godown, Gate No., Landmark"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Goods Type *
                </label>
                <select
                  value={goodsType}
                  onChange={(e) => setGoodsType(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                >
                  {GOODS_TYPES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Truck Type *
                </label>
                <select
                  value={truckType}
                  onChange={(e) => setTruckType(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                >
                  {TRUCK_TYPES.map((tt) => (
                    <option key={tt} value={tt}>
                      {tt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Weight (T) *
                </label>
                <input
                  required
                  inputMode="numeric"
                  maxLength={3}
                  onKeyDown={allowDigitsKeyDown}
                  value={weightTons}
                  onChange={(e) => setWeightTons(sanitizeBoundedIntString(e.target.value, 3, 100))}
                  placeholder="14"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Budget (₹) *
                </label>
                <input
                  required
                  inputMode="numeric"
                  maxLength={7}
                  onKeyDown={allowDigitsKeyDown}
                  value={budgetInr}
                  onChange={(e) => setBudgetInr(sanitizeBoundedIntString(e.target.value, 7, 5000000))}
                  placeholder="42000"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Pickup Date *
                </label>
                <input
                  required
                  type="date"
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  className="w-full h-10 px-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Additional Instructions
              </label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(sanitizeCompanyText(e.target.value, 300))}
                placeholder="Fragile cargo, loading dock hours, tarpaulin needed..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PackagePlus className="w-4 h-4" />
              )}
              <span>{submitting ? 'Publishing to Supabase...' : 'Publish Shipment'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (tab === 'LIST') {
    return (
      <div className="space-y-3">
        {schemaError && <SchemaWarningBanner message={schemaError} />}
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">
            My Shipments ({shipments.length})
          </h2>
          <button
            type="button"
            onClick={() => onTabChange('CREATE')}
            className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        {shipments.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-800">No shipments created yet</div>
            <p className="text-xs text-slate-500">
              Only shipments you create in Supabase appear here — no pre-generated data.
            </p>
            <button
              type="button"
              onClick={() => onTabChange('CREATE')}
              className="mt-2 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer"
            >
              Create First Shipment
            </button>
          </div>
        ) : (
          shipments.map((s) => {
            const expanded = expandedId === s.id;
            return (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-3.5 space-y-3 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-teal-700">
                        {s.shipmentCode}
                      </span>
                      {s.isReturnLoad && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                          RETURN LOAD
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 flex items-center gap-1 mt-0.5">
                      <span>{s.pickupCity}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span>{s.destinationCity}</span>
                    </div>
                  </div>
                  <StatusBadge status={s.status} />
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                  <span>{s.goodsType}</span>
                  <span>·</span>
                  <span className="font-semibold text-slate-900">{s.weightTons}T</span>
                  <span>·</span>
                  <span className="font-bold text-teal-700">
                    ₹{s.budgetInr.toLocaleString('en-IN')}
                  </span>
                  <span>·</span>
                  <span>Pickup {s.pickupDate}</span>
                </div>

                {s.transporterName && (
                  <div className="rounded-xl bg-teal-50/70 border border-teal-200 p-2.5 text-[11px] space-y-1">
                    <div className="font-bold text-teal-900">
                      Transporter: {s.transporterName}
                    </div>
                    {s.driverName && (
                      <div className="text-teal-800">
                        Driver: {s.driverName} · Truck:{' '}
                        <span className="font-mono font-bold">{s.truckRegistration}</span>
                      </div>
                    )}
                  </div>
                )}

                {s.deliveryProofNote && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-900 flex items-start gap-1.5">
                    <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <strong>Delivery Proof:</strong> {s.deliveryProofNote}
                    </div>
                  </div>
                )}

                <EtaBreakdownCard shipment={s} />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : s.id)}
                    className="flex-1 min-h-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    {expanded ? 'Hide Timeline' : 'View Timeline & Details'}
                  </button>
                  {canCancelShipment(s.status) && (
                    <button
                      type="button"
                      onClick={() => setCancelConfirmId(s.id)}
                      className="min-h-[36px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>

                {expanded && (
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div className="text-[11px] text-slate-600 space-y-1">
                      <div>
                        <strong>Truck Type:</strong> {s.truckType}
                      </div>
                      {s.pickupAddress && (
                        <div>
                          <strong>Pickup Address:</strong> {s.pickupAddress}
                        </div>
                      )}
                      {s.destinationAddress && (
                        <div>
                          <strong>Drop Address:</strong> {s.destinationAddress}
                        </div>
                      )}
                      {s.instructions && (
                        <div>
                          <strong>Instructions:</strong> {s.instructions}
                        </div>
                      )}
                    </div>
                    <WeatherRouteInsightButton shipment={s} onNotifyToast={onNotifyToast} />
                    <ShipmentTimeline shipment={s} />
                  </div>
                )}

                {cancelConfirmId === s.id && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 space-y-2">
                    <div className="text-xs font-bold text-rose-900">
                      Cancel shipment {s.shipmentCode}?
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={cancellingId === s.id}
                        onClick={() => void handleCancelShipment(s.id)}
                        className="flex-1 min-h-[34px] rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        {cancellingId === s.id ? 'Cancelling...' : 'Yes, Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelConfirmId(null)}
                        className="flex-1 min-h-[34px] rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                      >
                        Keep Shipment
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    );
  }

  if (tab === 'ALERTS') {
    return (
      <NotificationCenterPanel
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkRead={(id) => void onMarkRead(id)}
        onMarkAllRead={() => void onMarkAllRead()}
      />
    );
  }

  if (tab === 'IMPACT') {
    return <SustainabilityPanel data={sustainability} />;
  }

  if (tab === 'PROFILE') {
    return (
      <div className="space-y-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase font-bold text-teal-700">
                Role Locked · Shipper
              </div>
              <div className="text-sm font-extrabold text-slate-900 truncate">
                {shipperProfile?.companyName || userDisplayName}
              </div>
              <div className="text-xs text-slate-500 truncate">{userEmail}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] border-t border-slate-100 pt-3">
            <div>
              <span className="text-slate-400">City</span>
              <div className="font-bold text-slate-800">{shipperProfile?.dispatchCity || '—'}</div>
            </div>
            <div>
              <span className="text-slate-400">Phone</span>
              <div className="font-bold text-slate-800">{shipperProfile?.phone || '—'}</div>
            </div>
            <div>
              <span className="text-slate-400">GSTIN</span>
              <div className="font-mono font-bold text-slate-800">{shipperProfile?.gstin || '—'}</div>
            </div>
            <div>
              <span className="text-slate-400">Cargo</span>
              <div className="font-bold text-slate-800">{shipperProfile?.cargoCategory || '—'}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={onEditProfile}
              className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>
            <button
              type="button"
              onClick={onOpenLanguageModal}
              className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Language</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[40px] rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  // HOME Overview
  return (
    <div className="space-y-3.5">
      {schemaError && <SchemaWarningBanner message={schemaError} />}

      <div className="rounded-2xl bg-gradient-to-br from-teal-700 to-slate-900 text-white p-4 space-y-2.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-wider text-teal-200 font-bold">
            Shipper Cockpit · Supabase Live
          </span>
          <ShieldCheck className="w-4 h-4 text-emerald-300" />
        </div>
        <h2 className="text-lg font-extrabold leading-tight">
          {shipperProfile?.companyName || userDisplayName}
        </h2>
        <p className="text-[11px] text-teal-100 leading-relaxed">
          Create real shipments and TruckBuddy AI automatically notifies transporters with return-load opportunities to cut empty journeys & CO₂.
        </p>
        <button
          type="button"
          onClick={() => onTabChange('CREATE')}
          className="w-full min-h-[42px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <PackagePlus className="w-4 h-4" />
          <span>Create New Shipment</span>
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white rounded-2xl border border-slate-200 p-3 text-center">
          <div className="text-[10px] text-slate-500 font-semibold">Total</div>
          <div className="text-xl font-extrabold text-slate-900">{shipments.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3 text-center">
          <div className="text-[10px] text-slate-500 font-semibold">Active</div>
          <div className="text-xl font-extrabold text-teal-700">{activeCount}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3 text-center">
          <div className="text-[10px] text-slate-500 font-semibold">Delivered</div>
          <div className="text-xl font-extrabold text-emerald-700">{deliveredCount}</div>
        </div>
      </div>

      {shipments.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Latest Shipment
            </h3>
            <button
              type="button"
              onClick={() => onTabChange('LIST')}
              className="text-[11px] font-bold text-teal-700 cursor-pointer"
            >
              View all →
            </button>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] font-bold text-teal-700">
                  {shipments[0].shipmentCode}
                </div>
                <div className="text-sm font-extrabold text-slate-900">
                  {shipments[0].pickupCity} → {shipments[0].destinationCity}
                </div>
              </div>
              <StatusBadge status={shipments[0].status} />
            </div>
            <EtaBreakdownCard shipment={shipments[0]} />
            <ShipmentTimeline shipment={shipments[0]} />
          </div>
        </div>
      )}

      {unreadCount > 0 && (
        <button
          type="button"
          onClick={() => onTabChange('ALERTS')}
          className="w-full rounded-2xl bg-teal-50 border border-teal-200 p-3 flex items-center justify-between text-xs cursor-pointer"
        >
          <span className="font-bold text-teal-900 inline-flex items-center gap-2">
            <Bell className="w-4 h-4 text-teal-700" />
            {unreadCount} unread shipment update(s)
          </span>
          <span className="font-bold text-teal-700">Open →</span>
        </button>
      )}
    </div>
  );
}

/* ============================================================================
   2. TRANSPORTER COCKPIT (Marketplace + Prominent AI Return Load + Fleet)
   ============================================================================ */
export function TransporterMarketplaceView(
  props: CommonCockpitProps & {
    transporterProfile: DbTransporterProfile | null;
    trucks: MarketplaceTruck[];
    drivers: MarketplaceDriver[];
    returnMatches: ReturnLoadMatchRecord[];
  }
) {
  const {
    tab,
    onTabChange,
    shipments,
    trucks,
    drivers,
    returnMatches,
    notifications,
    unreadCount,
    sustainability,
    schemaError,
    userEmail,
    userDisplayName,
    transporterProfile,
    onRefreshAll,
    onMarkRead,
    onMarkAllRead,
    onNotifyToast,
    onOpenLanguageModal,
    onEditProfile,
    onSignOut,
  } = props;

  // Marketplace filters
  const [searchOrigin, setSearchOrigin] = useState('');
  const [searchDest, setSearchDest] = useState('');
  const [filterTruckType, setFilterTruckType] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [listMode, setListMode] = useState<'AVAILABLE' | 'MY_TRIPS'>('AVAILABLE');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Assign modal state
  const [assigningShipment, setAssigningShipment] = useState<MarketplaceShipment | null>(null);
  const [selectedTruckId, setSelectedTruckId] = useState('');
  const [selectedDriverUid, setSelectedDriverUid] = useState('');
  const [assignError, setAssignError] = useState<string | null>(null);

  // Add truck form
  const [regNo, setRegNo] = useState('');
  const [newTruckType, setNewTruckType] = useState<string>(TRUCK_TYPES[0]);
  const [capacityTons, setCapacityTons] = useState('18');
  const [truckCity, setTruckCity] = useState('');
  const [truckError, setTruckError] = useState<string | null>(null);

  // Add driver account form
  const [drvName, setDrvName] = useState('');
  const [drvPhone, setDrvPhone] = useState('');
  const [drvEmail, setDrvEmail] = useState('');
  const [drvPassword, setDrvPassword] = useState('');
  const [drvLicense, setDrvLicense] = useState('');
  const [drvExp, setDrvExp] = useState('4');
  const [drvCity, setDrvCity] = useState('');
  const [drvError, setDrvError] = useState<string | null>(null);

  const availableShipments = useMemo(() => {
    return shipments.filter((s) => {
      if (s.status !== 'PENDING') return false;
      if (
        searchOrigin &&
        !s.pickupCity.toLowerCase().includes(searchOrigin.toLowerCase())
      ) {
        return false;
      }
      if (
        searchDest &&
        !s.destinationCity.toLowerCase().includes(searchDest.toLowerCase())
      ) {
        return false;
      }
      if (filterTruckType && s.truckType !== filterTruckType) return false;
      if (maxBudget && Number(maxBudget) > 0 && s.budgetInr > Number(maxBudget)) {
        return false;
      }
      return true;
    });
  }, [shipments, searchOrigin, searchDest, filterTruckType, maxBudget]);

  const myTrips = useMemo(
    () => shipments.filter((s) => s.status !== 'PENDING'),
    [shipments]
  );

  const alertedMatches = useMemo(
    () => returnMatches.filter((m) => m.status === 'ALERTED'),
    [returnMatches]
  );

  async function handleAcceptOrReject(shipmentId: string, action: 'ACCEPT' | 'REJECT') {
    setBusyId(shipmentId);
    try {
      const res = await authFetch(`/api/shipments/${shipmentId}/accept`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotifyToast('Action failed', data.error || 'Could not update shipment.');
        return;
      }
      onNotifyToast(
        action === 'ACCEPT' ? 'Shipment Accepted!' : 'Shipment Dismissed',
        action === 'ACCEPT'
          ? 'Now assign an available truck and driver from My Trips.'
          : 'Hidden from your available feed.'
      );
      await onRefreshAll();
      if (action === 'ACCEPT') {
        setListMode('MY_TRIPS');
        onTabChange('LIST');
      }
    } catch {
      onNotifyToast('Network error', 'Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRespondReturnMatch(
    matchId: string,
    decision: 'ACCEPT' | 'REJECT'
  ) {
    setBusyId(matchId);
    try {
      const res = await authFetch(`/api/return-loads/${matchId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      const data = (await res.json()) as {
        error?: string;
        shipment?: MarketplaceShipment;
      };
      if (!res.ok) {
        onNotifyToast('Return Load Action Failed', data.error || 'Please retry.');
        return;
      }
      onNotifyToast(
        decision === 'ACCEPT'
          ? 'Return Load Accepted!'
          : 'Return Load Rejected',
        decision === 'ACCEPT'
          ? `${data.shipment?.shipmentCode || 'Load'} linked to your outbound trip! Assign your truck & driver now.`
          : 'Opportunity dismissed.'
      );
      await onRefreshAll();
      if (decision === 'ACCEPT') {
        setListMode('MY_TRIPS');
        onTabChange('LIST');
      }
    } catch {
      onNotifyToast('Network error', 'Could not respond to return load.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assigningShipment) return;
    setAssignError(null);
    if (!selectedTruckId || !selectedDriverUid) {
      setAssignError('Select both a truck and a driver.');
      return;
    }
    setBusyId(assigningShipment.id);
    try {
      const res = await authFetch(`/api/shipments/${assigningShipment.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          truckId: selectedTruckId,
          driverUid: selectedDriverUid,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAssignError(data.error || 'Assignment failed.');
        return;
      }
      onNotifyToast(
        'Truck & Driver Assigned',
        `Shipper and driver notified in real time.`
      );
      setAssigningShipment(null);
      setSelectedTruckId('');
      setSelectedDriverUid('');
      await onRefreshAll();
    } catch {
      setAssignError('Network error while assigning.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddTruck(e: React.FormEvent) {
    e.preventDefault();
    setTruckError(null);
    setBusyId('add-truck');
    try {
      const res = await authFetch('/api/fleet/trucks', {
        method: 'POST',
        body: JSON.stringify({
          registrationNumber: regNo,
          truckType: newTruckType,
          capacityTons: Number(capacityTons),
          currentCity: truckCity,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setTruckError(data.error || 'Failed to register truck.');
        return;
      }
      setRegNo('');
      setTruckCity('');
      onNotifyToast('Truck Registered', 'Ready to assign to shipments.');
      await onRefreshAll();
    } catch {
      setTruckError('Network error.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddDriver(e: React.FormEvent) {
    e.preventDefault();
    setDrvError(null);
    setBusyId('add-driver');
    try {
      const res = await authFetch('/api/fleet/drivers', {
        method: 'POST',
        body: JSON.stringify({
          fullName: drvName,
          phone: drvPhone,
          email: drvEmail,
          password: drvPassword,
          licenseNumber: drvLicense,
          experienceYears: Number(drvExp || 1),
          homeCity: drvCity,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDrvError(data.error || 'Failed to create driver account.');
        return;
      }
      setDrvName('');
      setDrvPhone('');
      setDrvEmail('');
      setDrvPassword('');
      setDrvLicense('');
      setDrvCity('');
      onNotifyToast(
        'Driver Account Created',
        'Driver can now log in separately using their mobile number or email.'
      );
      await onRefreshAll();
    } catch {
      setDrvError('Network error.');
    } finally {
      setBusyId(null);
    }
  }

  const assignModal = assigningShipment && (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={(e) => void handleAssignSubmit(e)}
        className="w-full max-w-sm bg-white rounded-2xl p-4 space-y-3 shadow-xl border border-slate-200"
      >
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] font-mono font-bold text-teal-700">
              ASSIGN FLEET · {assigningShipment.shipmentCode}
            </div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {assigningShipment.pickupCity} → {assigningShipment.destinationCity}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setAssigningShipment(null)}
            className="text-xs text-slate-400 hover:text-slate-700 px-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {assignError && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-medium">
            {assignError}
          </div>
        )}

        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
            Select Registered Truck
          </label>
          <select
            required
            value={selectedTruckId}
            onChange={(e) => setSelectedTruckId(e.target.value)}
            className="w-full h-10 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
          >
            <option value="">Choose truck...</option>
            {trucks.map((t) => (
              <option key={t.id} value={t.id} disabled={t.status !== 'AVAILABLE'}>
                {t.registrationNumber} · {t.capacityTons}T ({t.status})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
            Select Driver Account
          </label>
          <select
            required
            value={selectedDriverUid}
            onChange={(e) => setSelectedDriverUid(e.target.value)}
            className="w-full h-10 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
          >
            <option value="">Choose driver...</option>
            {drivers.map((d) => (
              <option key={d.driverUid} value={d.driverUid} disabled={d.status !== 'AVAILABLE'}>
                {d.fullName} · {d.phone} ({d.status})
              </option>
            ))}
          </select>
          <p className="text-[10px] text-slate-500 mt-1">
            Busy trucks/drivers are locked automatically to prevent double-booking.
          </p>
        </div>

        <button
          type="submit"
          disabled={busyId === assigningShipment.id}
          className="w-full min-h-[42px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          {busyId === assigningShipment.id ? 'Assigning...' : 'Confirm Assignment'}
        </button>
      </form>
    </div>
  );

  if (tab === 'RETURN_LOADS') {
    return (
      <div className="space-y-3.5">
        {schemaError && <SchemaWarningBanner message={schemaError} />}
        <div className="rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-700 text-white p-4 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-200 font-bold flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            Primary USP · Return-Load Engine
          </div>
          <h2 className="text-base font-extrabold">AI Return Load Opportunities</h2>
          <p className="text-[11px] text-emerald-100">
            Matches real available opposite-direction shipments from Supabase against your active and completed deliveries. Zero fabricated loads.
          </p>
        </div>

        <ReturnLoadAlertBanner
          matches={returnMatches}
          busyId={busyId}
          onAccept={(id) => void handleRespondReturnMatch(id, 'ACCEPT')}
          onReject={(id) => void handleRespondReturnMatch(id, 'REJECT')}
        />

        {returnMatches.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
            <Sparkles className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-800">
              No return-load matches yet
            </div>
            <p className="text-xs text-slate-500">
              Accept an outgoing shipment (e.g., Indore → Mumbai). When a shipper posts a return load (Mumbai → Indore), TruckBuddy AI automatically ranks and alerts you here!
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {returnMatches.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl border p-3.5 space-y-2.5 ${
                  m.status === 'ALERTED'
                    ? 'bg-emerald-50/70 border-emerald-400'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono text-emerald-700 font-bold">
                      {m.returnShipment?.shipmentCode} · {m.matchScore}% MATCH
                    </div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {m.returnShipment?.pickupCity} → {m.returnShipment?.destinationCity}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Return leg for {m.outboundShipment?.pickupCity} → {m.outboundShipment?.destinationCity}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800">
                    {m.status}
                  </span>
                </div>

                <p className="text-[11px] text-slate-700">{m.matchReason}</p>

                <div className="grid grid-cols-3 gap-2 text-[11px] bg-white/80 rounded-xl p-2 border border-slate-100">
                  <div>
                    <div className="text-[9px] text-slate-400 uppercase">Earnings</div>
                    <div className="font-bold text-slate-900 inline-flex items-center">
                      <IndianRupee className="w-3 h-3" />
                      {m.expectedEarningsInr.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400 uppercase">Fuel Saved*</div>
                    <div className="font-bold text-emerald-700">
                      {m.estimatedFuelSavedLitres} L
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-400 uppercase">CO₂ Saved*</div>
                    <div className="font-bold text-emerald-700">
                      {m.estimatedCo2SavedKg} kg
                    </div>
                  </div>
                </div>

                {m.status === 'ALERTED' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => void handleRespondReturnMatch(m.id, 'ACCEPT')}
                      className="min-h-[38px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      Accept Return Load
                    </button>
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => void handleRespondReturnMatch(m.id, 'REJECT')}
                      className="min-h-[38px] rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {assignModal}
      </div>
    );
  }

  if (tab === 'FLEET') {
    return (
      <div className="space-y-4">
        {schemaError && <SchemaWarningBanner message={schemaError} />}

        {/* Registered Trucks */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-teal-700" />
              My Trucks ({trucks.length})
            </h3>
          </div>
          {truckError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {truckError}
            </div>
          )}
          <form onSubmit={(e) => void handleAddTruck(e)} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={regNo}
                onChange={(e) => setRegNo(sanitizeAlphaNumDash(e.target.value, 16))}
                placeholder="MP09HH8821"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono"
              />
              <input
                required
                value={truckCity}
                onChange={(e) => setTruckCity(sanitizeLettersOnly(e.target.value, 40))}
                placeholder="Base city (Indore)"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={newTruckType}
                onChange={(e) => setNewTruckType(e.target.value)}
                className="col-span-2 h-9 px-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px]"
              >
                {TRUCK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                required
                inputMode="numeric"
                maxLength={3}
                onKeyDown={allowDigitsKeyDown}
                value={capacityTons}
                onChange={(e) => setCapacityTons(sanitizeBoundedIntString(e.target.value, 3, 100))}
                placeholder="Tons"
                className="h-9 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busyId === 'add-truck'}
              className="w-full min-h-[38px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {busyId === 'add-truck' ? 'Saving...' : '+ Register Truck'}
            </button>
          </form>

          <div className="space-y-2 pt-1">
            {trucks.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-2">
                No trucks registered yet.
              </div>
            ) : (
              trucks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-mono font-bold text-slate-900">
                      {t.registrationNumber}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t.truckType} · {t.capacityTons}T · {t.currentCity}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      t.status === 'AVAILABLE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Drivers with individual logins */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-teal-700" />
            My Drivers ({drivers.length})
          </h3>
          {drvError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {drvError}
            </div>
          )}
          <form onSubmit={(e) => void handleAddDriver(e)} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={drvName}
                onChange={(e) => setDrvName(sanitizeLettersOnly(e.target.value, 60))}
                placeholder="Driver full name"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <input
                required
                inputMode="numeric"
                maxLength={10}
                onKeyDown={allowDigitsKeyDown}
                value={drvPhone}
                onChange={(e) => setDrvPhone(sanitizeIndianPhone(e.target.value))}
                placeholder="10-digit mobile"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                value={drvEmail}
                onChange={(e) => setDrvEmail(sanitizeEmail(e.target.value))}
                placeholder="Email (optional)"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <input
                required
                type="password"
                value={drvPassword}
                onChange={(e) => setDrvPassword(e.target.value)}
                placeholder="Login password (6+)"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                value={drvLicense}
                onChange={(e) => setDrvLicense(sanitizeAlphaNumDash(e.target.value, 24))}
                placeholder="License No."
                className="col-span-2 h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono"
              />
              <input
                inputMode="numeric"
                maxLength={2}
                onKeyDown={allowDigitsKeyDown}
                value={drvExp}
                onChange={(e) => setDrvExp(sanitizeBoundedIntString(e.target.value, 2, 60))}
                placeholder="Yrs"
                className="h-9 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
            <input
              value={drvCity}
              onChange={(e) => setDrvCity(sanitizeLettersOnly(e.target.value, 40))}
              placeholder="Home city (e.g. Indore)"
              className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <button
              type="submit"
              disabled={busyId === 'add-driver'}
              className="w-full min-h-[38px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {busyId === 'add-driver' ? 'Creating Account...' : '+ Add Driver Login Account'}
            </button>
          </form>

          <div className="space-y-2 pt-1">
            {drivers.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-2">
                No drivers added yet.
              </div>
            ) : (
              drivers.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{d.fullName}</div>
                    <div className="text-[11px] text-slate-500">
                      {d.phone} · {d.licenseNumber} · {d.homeCity}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      d.status === 'AVAILABLE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {d.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'LIST') {
    const displayed = listMode === 'AVAILABLE' ? availableShipments : myTrips;
    return (
      <div className="space-y-3">
        {schemaError && <SchemaWarningBanner message={schemaError} />}

        <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setListMode('AVAILABLE')}
            className={`min-h-[34px] rounded-lg text-xs font-bold cursor-pointer ${
              listMode === 'AVAILABLE'
                ? 'bg-white text-teal-800 shadow-2xs'
                : 'text-slate-600'
            }`}
          >
            Marketplace ({availableShipments.length})
          </button>
          <button
            type="button"
            onClick={() => setListMode('MY_TRIPS')}
            className={`min-h-[34px] rounded-lg text-xs font-bold cursor-pointer ${
              listMode === 'MY_TRIPS'
                ? 'bg-white text-teal-800 shadow-2xs'
                : 'text-slate-600'
            }`}
          >
            My Trips ({myTrips.length})
          </button>
        </div>

        {listMode === 'AVAILABLE' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
              <Filter className="w-3.5 h-3.5 text-teal-700" />
              <span>Filter Live Shipments</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  value={searchOrigin}
                  onChange={(e) => setSearchOrigin(e.target.value)}
                  placeholder="Pickup city"
                  className="w-full h-8 pl-7 pr-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
                />
              </div>
              <input
                value={searchDest}
                onChange={(e) => setSearchDest(e.target.value)}
                placeholder="Destination city"
                className="w-full h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={filterTruckType}
                onChange={(e) => setFilterTruckType(e.target.value)}
                className="h-8 px-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
              >
                <option value="">All truck types</option>
                {TRUCK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                inputMode="numeric"
                maxLength={7}
                onKeyDown={allowDigitsKeyDown}
                value={maxBudget}
                onChange={(e) => setMaxBudget(sanitizeBoundedIntString(e.target.value, 7, 5000000))}
                placeholder="Max budget (₹)"
                className="h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
              />
            </div>
          </div>
        )}

        {displayed.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-1.5">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-xs font-bold text-slate-700">
              {listMode === 'AVAILABLE'
                ? 'No open shipments match your filters'
                : 'No accepted trips yet'}
            </div>
            <div className="text-[11px] text-slate-500">
              Real shipments created by shippers appear here immediately.
            </div>
          </div>
        ) : (
          displayed.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-teal-700">
                      {s.shipmentCode}
                    </span>
                    {s.isReturnLoad && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                        RETURN LOAD
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {s.pickupCity} → {s.destinationCity}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Shipper: {s.shipperCompany || s.shipperName}
                  </div>
                </div>
                <StatusBadge status={s.status} />
              </div>

              <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-slate-700">
                <span>{s.goodsType}</span>
                <span>·</span>
                <span className="font-bold">{s.weightTons}T</span>
                <span>·</span>
                <span>{s.truckType}</span>
                <span>·</span>
                <span className="font-extrabold text-teal-700">
                  ₹{s.budgetInr.toLocaleString('en-IN')}
                </span>
              </div>

              <EtaBreakdownCard shipment={s} />

              {s.status === 'PENDING' ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => void handleAcceptOrReject(s.id, 'ACCEPT')}
                    className="min-h-[38px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    Accept Shipment
                  </button>
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => void handleAcceptOrReject(s.id, 'REJECT')}
                    className="min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    Reject
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {s.driverName && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px]">
                      <strong>Assigned:</strong> {s.driverName} ·{' '}
                      <span className="font-mono font-bold">{s.truckRegistration}</span>
                    </div>
                  )}
                  {(s.status === 'ACCEPTED' || s.status === 'DRIVER_ASSIGNED') && (
                    <button
                      type="button"
                      onClick={() => {
                        setAssignError(null);
                        setAssigningShipment(s);
                        setSelectedTruckId(s.truckId || '');
                        setSelectedDriverUid(s.driverUid || '');
                      }}
                      className="w-full min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {s.status === 'ACCEPTED' ? 'Assign Truck & Driver' : 'Change Assignment'}
                    </button>
                  )}
                  <WeatherRouteInsightButton shipment={s} onNotifyToast={onNotifyToast} />
                  <ShipmentTimeline shipment={s} />
                </div>
              )}
            </div>
          ))
        )}
        {assignModal}
      </div>
    );
  }

  if (tab === 'ALERTS') {
    return (
      <NotificationCenterPanel
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkRead={(id) => void onMarkRead(id)}
        onMarkAllRead={() => void onMarkAllRead()}
        onOpenReturnLoads={() => onTabChange('RETURN_LOADS')}
      />
    );
  }

  if (tab === 'IMPACT') {
    return <SustainabilityPanel data={sustainability} />;
  }

  if (tab === 'PROFILE') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
            <Truck className="w-6 h-6 text-teal-400" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase font-bold text-teal-700">
              Role Locked · Transporter
            </div>
            <div className="text-sm font-extrabold text-slate-900 truncate">
              {transporterProfile?.companyName || userDisplayName}
            </div>
            <div className="text-xs text-slate-500 truncate">{userEmail}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] border-t border-slate-100 pt-3">
          <div>
            <span className="text-slate-400">Corridor</span>
            <div className="font-bold text-slate-800">{transporterProfile?.operatingCorridor || '—'}</div>
          </div>
          <div>
            <span className="text-slate-400">Base City</span>
            <div className="font-bold text-slate-800">{transporterProfile?.baseCity || '—'}</div>
          </div>
          <div>
            <span className="text-slate-400">Registered Trucks</span>
            <div className="font-bold text-slate-800">{trucks.length}</div>
          </div>
          <div>
            <span className="text-slate-400">Drivers</span>
            <div className="font-bold text-slate-800">{drivers.length}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-2">
          <button
            type="button"
            onClick={onEditProfile}
            className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Profile</span>
          </button>
          <button
            type="button"
            onClick={onOpenLanguageModal}
            className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Language</span>
          </button>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[40px] rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    );
  }

  // HOME Overview (Prominent Return Load Alert Box FIRST!)
  return (
    <div className="space-y-3.5">
      {schemaError && <SchemaWarningBanner message={schemaError} />}

      <ReturnLoadAlertBanner
        matches={returnMatches}
        busyId={busyId}
        onAccept={(id) => void handleRespondReturnMatch(id, 'ACCEPT')}
        onReject={(id) => void handleRespondReturnMatch(id, 'REJECT')}
        onViewDetails={() => onTabChange('RETURN_LOADS')}
      />

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setListMode('AVAILABLE');
            onTabChange('LIST');
          }}
          className="bg-white rounded-2xl border border-slate-200 p-3 text-left hover:border-teal-400 cursor-pointer"
        >
          <div className="text-[10px] text-slate-500 font-semibold">Open Marketplace</div>
          <div className="text-2xl font-extrabold text-teal-700">{availableShipments.length}</div>
          <div className="text-[10px] text-slate-400">Available shipments →</div>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('RETURN_LOADS')}
          className="bg-white rounded-2xl border border-slate-200 p-3 text-left hover:border-emerald-400 cursor-pointer"
        >
          <div className="text-[10px] text-slate-500 font-semibold">Return Load Alerts</div>
          <div className="text-2xl font-extrabold text-emerald-700">{alertedMatches.length}</div>
          <div className="text-[10px] text-slate-400">AI matches waiting →</div>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('FLEET')}
          className="bg-white rounded-2xl border border-slate-200 p-3 text-left cursor-pointer"
        >
          <div className="text-[10px] text-slate-500 font-semibold">My Trucks</div>
          <div className="text-xl font-extrabold text-slate-900">{trucks.length}</div>
          <div className="text-[10px] text-emerald-700">
            {trucks.filter((t) => t.status === 'AVAILABLE').length} available
          </div>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('FLEET')}
          className="bg-white rounded-2xl border border-slate-200 p-3 text-left cursor-pointer"
        >
          <div className="text-[10px] text-slate-500 font-semibold">My Drivers</div>
          <div className="text-xl font-extrabold text-slate-900">{drivers.length}</div>
          <div className="text-[10px] text-emerald-700">
            {drivers.filter((d) => d.status === 'AVAILABLE').length} available
          </div>
        </button>
      </div>

      <button
        type="button"
        onClick={() => onTabChange('IMPACT')}
        className="w-full rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-between text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <Leaf className="w-5 h-5 text-emerald-700" />
          <div>
            <div className="text-xs font-extrabold text-emerald-900">
              Sustainability Impact
            </div>
            <div className="text-[11px] text-emerald-700">
              {sustainability?.emptyReturnTripsAvoided ?? 0} empty return trip(s) avoided ·{' '}
              {sustainability?.estimatedCo2SavedKg ?? 0} kg CO₂ est. saved
            </div>
          </div>
        </div>
        <span className="text-xs font-bold text-emerald-800">→</span>
      </button>

      {assignModal}
    </div>
  );
}

/* ============================================================================
   3. DRIVER COCKPIT (Only Assigned Jobs + Live Status Buttons + Proof)
   ============================================================================ */
export function DriverMarketplaceView(
  props: CommonCockpitProps & { driverProfile: DbDriverProfile | null }
) {
  const {
    tab,
    onTabChange,
    shipments,
    notifications,
    unreadCount,
    sustainability,
    schemaError,
    userEmail,
    userDisplayName,
    driverProfile,
    onRefreshAll,
    onMarkRead,
    onMarkAllRead,
    onNotifyToast,
    onOpenLanguageModal,
    onEditProfile,
    onSignOut,
  } = props;

  const [busyId, setBusyId] = useState<string | null>(null);
  const [proofNotes, setProofNotes] = useState<Record<string, string>>({});

  const activeJobs = shipments.filter(
    (s) => s.status !== 'DELIVERED' && s.status !== 'CANCELLED'
  );
  const completedJobs = shipments.filter((s) => s.status === 'DELIVERED');

  async function handleAdvanceStatus(
    shipment: MarketplaceShipment,
    nextStatus: ShipmentStatus
  ) {
    setBusyId(shipment.id);
    try {
      const res = await authFetch(`/api/shipments/${shipment.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: nextStatus,
          deliveryProofNote:
            nextStatus === 'DELIVERED' ? proofNotes[shipment.id] || '' : undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        returnMatchesCreated?: number;
      };
      if (!res.ok) {
        onNotifyToast('Update failed', data.error || 'Could not update status.');
        return;
      }
      onNotifyToast(
        nextStatus === 'DELIVERED'
          ? 'Delivery Completed!'
          : `Status Updated: ${nextStatus.replace(/_/g, ' ')}`,
        data.returnMatchesCreated && data.returnMatchesCreated > 0
          ? `Transporter alerted with ${data.returnMatchesCreated} return-load opportunity!`
          : 'Shipper and transporter dashboards updated automatically.'
      );
      await onRefreshAll();
    } catch {
      onNotifyToast('Network error', 'Please retry status update.');
    } finally {
      setBusyId(null);
    }
  }

  if (tab === 'LIST') {
    return (
      <div className="space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">
          Completed Deliveries ({completedJobs.length})
        </h2>
        {completedJobs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-1.5">
            <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-xs font-bold text-slate-700">No completed trips yet</div>
          </div>
        ) : (
          completedJobs.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-slate-900">
                  {s.pickupCity} → {s.destinationCity}
                </div>
                <StatusBadge status={s.status} />
              </div>
              <div className="text-[11px] text-slate-600">
                {s.shipmentCode} · {s.goodsType} ({s.weightTons}T)
              </div>
              {s.deliveryProofNote && (
                <div className="text-[11px] text-emerald-800 bg-emerald-50 rounded-lg p-2">
                  Proof: {s.deliveryProofNote}
                </div>
              )}
              <ShipmentTimeline shipment={s} />
            </div>
          ))
        )}
      </div>
    );
  }

  if (tab === 'ALERTS') {
    return (
      <NotificationCenterPanel
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkRead={(id) => void onMarkRead(id)}
        onMarkAllRead={() => void onMarkAllRead()}
      />
    );
  }

  if (tab === 'IMPACT') {
    return <SustainabilityPanel data={sustainability} />;
  }

  if (tab === 'PROFILE') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white flex items-center justify-center">
            <User className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase font-bold text-teal-700">
              Role Locked · Driver
            </div>
            <div className="text-sm font-extrabold text-slate-900 truncate">
              {driverProfile?.fullName || userDisplayName}
            </div>
            <div className="text-xs text-slate-500 truncate">{userEmail}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] border-t border-slate-100 pt-3">
          <div>
            <span className="text-slate-400">License</span>
            <div className="font-mono font-bold text-slate-800">
              {driverProfile?.licenseNumber || '—'}
            </div>
          </div>
          <div>
            <span className="text-slate-400">Phone</span>
            <div className="font-bold text-slate-800">{driverProfile?.phone || '—'}</div>
          </div>
          <div>
            <span className="text-slate-400">Home City</span>
            <div className="font-bold text-slate-800">{driverProfile?.homeCity || '—'}</div>
          </div>
          <div>
            <span className="text-slate-400">Completed Trips</span>
            <div className="font-bold text-emerald-700">{completedJobs.length}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-2">
          <button
            type="button"
            onClick={onEditProfile}
            className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Profile</span>
          </button>
          <button
            type="button"
            onClick={onOpenLanguageModal}
            className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Language</span>
          </button>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[40px] rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    );
  }

  // HOME: Assigned Shipments Cockpit
  return (
    <div className="space-y-3.5">
      {schemaError && <SchemaWarningBanner message={schemaError} />}

      <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-teal-300 font-bold">
          Driver Cockpit · Assigned Jobs Only
        </div>
        <h2 className="text-base font-extrabold">
          {driverProfile?.fullName || userDisplayName}
        </h2>
        <div className="text-[11px] text-slate-300 flex items-center gap-3">
          <span>Active: <strong className="text-white">{activeJobs.length}</strong></span>
          <span>Completed: <strong className="text-emerald-300">{completedJobs.length}</strong></span>
        </div>
      </div>

      {activeJobs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
          <Clock className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">No active shipment assigned</div>
          <p className="text-xs text-slate-500">
            Once your transporter assigns a job to you, it will appear here automatically.
          </p>
        </div>
      ) : (
        activeJobs.map((s) => {
          const action = DRIVER_NEXT_STATUS[s.status];
          const isDeliverStep = action?.next === 'DELIVERED';
          return (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-bold text-teal-700">
                    {s.shipmentCode}
                  </span>
                  <div className="text-base font-extrabold text-slate-900 flex items-center gap-1 mt-0.5">
                    <span>{s.pickupCity}</span>
                    <ArrowRight className="w-4 h-4 text-teal-700" />
                    <span>{s.destinationCity}</span>
                  </div>
                </div>
                <StatusBadge status={s.status} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <div>
                  <span className="text-slate-400">Goods</span>
                  <div className="font-bold text-slate-800">{s.goodsType}</div>
                </div>
                <div>
                  <span className="text-slate-400">Weight</span>
                  <div className="font-bold text-slate-800">{s.weightTons} Tons</div>
                </div>
                <div>
                  <span className="text-slate-400">Transporter</span>
                  <div className="font-bold text-slate-800">{s.transporterName || '—'}</div>
                </div>
                <div>
                  <span className="text-slate-400">Truck</span>
                  <div className="font-mono font-bold text-slate-800">
                    {s.truckRegistration || '—'}
                  </div>
                </div>
              </div>

              {(s.pickupAddress || s.destinationAddress) && (
                <div className="text-[11px] text-slate-600 space-y-1">
                  {s.pickupAddress && (
                    <div className="flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Pickup:</strong> {s.pickupAddress}
                      </span>
                    </div>
                  )}
                  {s.destinationAddress && (
                    <div className="flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Drop:</strong> {s.destinationAddress}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {s.shipperPhone && (
                <a
                  href={`tel:${s.shipperPhone}`}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-700"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Contact Shipper: {s.shipperPhone}</span>
                </a>
              )}

              <EtaBreakdownCard shipment={s} />
              <WeatherRouteInsightButton shipment={s} onNotifyToast={onNotifyToast} />

              {isDeliverStep && (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Delivery Confirmation / Proof Note
                  </label>
                  <input
                    value={proofNotes[s.id] || ''}
                    onChange={(e) =>
                      setProofNotes((prev) => ({
                        ...prev,
                        [s.id]: sanitizeCompanyText(e.target.value, 200),
                      }))
                    }
                    placeholder="e.g. Received by warehouse mgr, POD signed"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  />
                </div>
              )}

              {action && (
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() => void handleAdvanceStatus(s, action.next)}
                  className={`w-full min-h-[44px] rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors ${
                    isDeliverStep
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-teal-700 hover:bg-teal-800'
                  }`}
                >
                  {busyId === s.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{busyId === s.id ? 'Updating...' : action.label}</span>
                </button>
              )}

              <ShipmentTimeline shipment={s} />
            </div>
          );
        })
      )}

      {unreadCount > 0 && (
        <button
          type="button"
          onClick={() => onTabChange('ALERTS')}
          className="w-full rounded-2xl bg-teal-50 border border-teal-200 p-3 flex items-center justify-between text-xs cursor-pointer"
        >
          <span className="font-bold text-teal-900 inline-flex items-center gap-2">
            <Bell className="w-4 h-4 text-teal-700" />
            {unreadCount} unread assignment alert(s)
          </span>
          <span className="font-bold text-teal-700">Open →</span>
        </button>
      )}
    </div>
  );
}
