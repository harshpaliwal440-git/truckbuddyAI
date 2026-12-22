'use client';

import React from 'react';
import {
  Sparkles,
  Leaf,
  Fuel,
  CloudRain,
  Clock,
  CheckCircle2,
  Bell,
  ArrowRight,
  Route,
  AlertTriangle,
  Check,
  X,
  IndianRupee,
  TrendingDown,
  ShieldCheck,
  Info,
} from 'lucide-react';
import {
  SHIPMENT_LIFECYCLE_ORDER,
  SHIPMENT_STATUS_LABELS,
  type ShipmentStatus,
} from '@/lib/logistics-engine.ts';
import type {
  MarketplaceNotification,
  MarketplaceShipment,
  ReturnLoadMatchRecord,
  SustainabilitySummary,
} from '@/lib/marketplace-types.ts';

export function StatusBadge({ status }: { status: ShipmentStatus }) {
  const styles: Record<ShipmentStatus, string> = {
    PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
    ACCEPTED: 'bg-sky-50 text-sky-800 border-sky-200',
    DRIVER_ASSIGNED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    DRIVER_ACCEPTED: 'bg-violet-50 text-violet-800 border-violet-200',
    AT_PICKUP: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    PICKED_UP: 'bg-teal-50 text-teal-800 border-teal-200',
    IN_TRANSIT: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    DELIVERED: 'bg-emerald-600 text-white border-emerald-700',
    CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border whitespace-nowrap ${styles[status]}`}
    >
      {SHIPMENT_STATUS_LABELS[status]}
    </span>
  );
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Not scheduled';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function EtaBreakdownCard({ shipment }: { shipment: MarketplaceShipment }) {
  const delivered = shipment.status === 'DELIVERED';
  const cancelled = shipment.status === 'CANCELLED';
  const remaining =
    delivered || cancelled
      ? 0
      : Math.max(
          0,
          Number(
            (
              shipment.estimatedDurationHrs *
              ((100 -
                (SHIPMENT_LIFECYCLE_ORDER.indexOf(shipment.status) + 1) * 11) /
                100)
            ).toFixed(1)
          )
        );

  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200/90 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
          <Clock className="w-3.5 h-3.5 text-teal-700" />
          <span>Estimated Delivery (ETA)</span>
        </div>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
          ESTIMATE
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="bg-white rounded-lg p-2 border border-slate-100">
          <div className="text-[10px] text-slate-500">Road Distance</div>
          <div className="font-bold text-slate-900">
            {shipment.distanceKm} km
          </div>
          <div className="text-[10px] text-teal-700 truncate">
            {shipment.highwayTag}
          </div>
        </div>
        <div className="bg-white rounded-lg p-2 border border-slate-100">
          <div className="text-[10px] text-slate-500">Est. Duration</div>
          <div className="font-bold text-slate-900">
            {shipment.estimatedDurationHrs} hrs
          </div>
          <div className="text-[10px] text-slate-500">
            {delivered ? 'Completed' : cancelled ? 'Cancelled' : `~${remaining}h left`}
          </div>
        </div>
        <div className="bg-white rounded-lg p-2 border border-slate-100">
          <div className="text-[10px] text-slate-500">Expected Pickup</div>
          <div className="font-semibold text-slate-900">
            {formatDateTime(shipment.estimatedPickupAt)}
          </div>
        </div>
        <div className="bg-white rounded-lg p-2 border border-slate-100">
          <div className="text-[10px] text-slate-500">Est. Delivery</div>
          <div className="font-semibold text-emerald-700">
            {delivered
              ? formatDateTime(shipment.deliveredAt)
              : formatDateTime(shipment.etaAt)}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600 pt-0.5">
        <span>
          Drive {shipment.estimatedDriveHrs}h + Rest {shipment.estimatedRestHrs}h + Buffer{' '}
          {shipment.estimatedBufferHrs}h
        </span>
        <span className="inline-flex items-center gap-1 font-medium">
          <CloudRain className="w-3 h-3 text-sky-600" />
          {shipment.weatherRisk} weather risk
        </span>
      </div>
    </div>
  );
}

export function ShipmentTimeline({ shipment }: { shipment: MarketplaceShipment }) {
  const currentIdx = SHIPMENT_LIFECYCLE_ORDER.indexOf(shipment.status);
  const cancelled = shipment.status === 'CANCELLED';

  return (
    <div className="space-y-3">
      {/* Compact horizontal progress rail */}
      {!cancelled && (
        <div className="grid grid-cols-8 gap-1">
          {SHIPMENT_LIFECYCLE_ORDER.map((step, i) => {
            const done = currentIdx >= i;
            return (
              <div key={step} className="flex flex-col items-center gap-1">
                <div
                  className={`h-1.5 w-full rounded-full transition-colors ${
                    done ? 'bg-teal-600' : 'bg-slate-200'
                  }`}
                  title={SHIPMENT_STATUS_LABELS[step]}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Activity Timeline */}
      {shipment.history && shipment.history.length > 0 && (
        <div className="space-y-2 border-l-2 border-slate-200 pl-3 ml-1.5">
          {shipment.history.map((ev) => (
            <div key={ev.id} className="relative text-[11px]">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600 border-2 border-white absolute -left-[18px] top-0.5" />
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800">
                  {SHIPMENT_STATUS_LABELS[ev.toStatus] || ev.toStatus}
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  {formatDateTime(ev.createdAt)}
                </span>
              </div>
              <div className="text-slate-600">{ev.note}</div>
              <div className="text-[10px] text-slate-400 capitalize">
                By {ev.changedByName || ev.changedByRole} ({ev.changedByRole})
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReturnLoadAlertBanner({
  matches,
  onAccept,
  onReject,
  onViewDetails,
  busyId,
}: {
  matches: ReturnLoadMatchRecord[];
  onAccept: (matchId: string) => void;
  onReject: (matchId: string) => void;
  onViewDetails?: (match: ReturnLoadMatchRecord) => void;
  busyId?: string | null;
}) {
  const activeAlerts = matches.filter((m) => m.status === 'ALERTED');
  if (activeAlerts.length === 0) return null;

  const top = activeAlerts[0];
  const out = top.outboundShipment;
  const ret = top.returnShipment;
  const isBusy = busyId === top.id;

  return (
    <div className="rounded-2xl bg-gradient-to-br from-emerald-700 via-teal-700 to-slate-900 text-white p-4 shadow-md border border-emerald-400/40 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-amber-300" />
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300 font-bold">
              Priority Alert · #{1} of {activeAlerts.length}
            </div>
            <h3 className="text-sm font-extrabold leading-tight">
              AI RETURN LOAD MATCH FOUND!
            </h3>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-300/40 text-[11px] font-mono font-bold text-emerald-100">
          {top.matchScore}% Match
        </span>
      </div>

      <div className="rounded-xl bg-white/10 backdrop-blur-xs p-3 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-emerald-200 text-[10px] uppercase font-bold">
            Your Outbound Truck
          </span>
          <span className="font-mono text-[10px] text-white/80">
            {out?.shipmentCode || 'Outbound'}
          </span>
        </div>
        <div className="font-bold flex items-center gap-1.5">
          <Route className="w-3.5 h-3.5 text-emerald-300" />
          <span>
            {out?.pickupCity || 'Origin'} → {out?.destinationCity || 'Destination'}
          </span>
        </div>

        <div className="border-t border-white/15 pt-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-amber-300 text-[10px] uppercase font-bold">
              Potential Return Shipment
            </span>
            <span className="font-mono text-[10px] text-white/80">
              {ret?.shipmentCode || 'Return'}
            </span>
          </div>
          <div className="font-extrabold text-sm flex items-center gap-1.5 mt-0.5">
            <span>{ret?.pickupCity || 'Pickup'}</span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
            <span>{ret?.destinationCity || 'Drop'}</span>
          </div>
          <div className="text-[11px] text-emerald-100 mt-1">
            Shipper: <span className="font-semibold text-white">{ret?.shipperCompany || ret?.shipperName || 'Verified Shipper'}</span> · {ret?.goodsType} ({ret?.weightTons}T)
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-white/10 p-2">
          <div className="text-[10px] text-emerald-200">Earnings</div>
          <div className="text-xs font-extrabold inline-flex items-center gap-0.5">
            <IndianRupee className="w-3 h-3" />
            {top.expectedEarningsInr.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-lg bg-white/10 p-2">
          <div className="text-[10px] text-emerald-200">Return Dist.</div>
          <div className="text-xs font-extrabold">{top.estimatedReturnDistanceKm} km</div>
        </div>
        <div className="rounded-lg bg-white/10 p-2">
          <div className="text-[10px] text-emerald-200">Est. CO₂ Saved</div>
          <div className="text-xs font-extrabold">{top.estimatedCo2SavedKg} kg</div>
        </div>
      </div>

      <p className="text-[11px] text-emerald-100/90 leading-snug">
        <strong className="text-white">Benefit:</strong> Avoid an otherwise empty return journey ({top.deadheadKm} km pickup gap · est. {top.estimatedFuelSavedLitres} L diesel saved).
      </p>

      <div className="grid grid-cols-3 gap-2">
        {onViewDetails && (
          <button
            type="button"
            onClick={() => onViewDetails(top)}
            className="min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer transition-colors"
          >
            View Load
          </button>
        )}
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onAccept(top.id)}
          className={`${onViewDetails ? '' : 'col-span-2'} min-h-[38px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60 transition-colors`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{isBusy ? 'Saving...' : 'Accept Return'}</span>
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onReject(top.id)}
          className="min-h-[38px] rounded-xl bg-rose-500/30 hover:bg-rose-500/50 border border-rose-300/30 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
          <span>Reject</span>
        </button>
      </div>
    </div>
  );
}

export function SustainabilityPanel({
  data,
}: {
  data: SustainabilitySummary | null;
}) {
  if (!data) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs text-slate-500">
        Loading sustainability impact from completed return journeys...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-700 text-white p-4 space-y-2 shadow-sm">
        <div className="flex items-center gap-2 text-emerald-200 text-[10px] font-mono font-bold uppercase tracking-wider">
          <Leaf className="w-3.5 h-3.5" />
          <span>TruckBuddy Sustainability Impact</span>
        </div>
        <h3 className="text-base font-extrabold leading-tight">
          Reducing Empty Truck Journeys & Carbon Emissions
        </h3>
        <p className="text-[11px] text-emerald-100 leading-relaxed">
          Calculated strictly from your completed return-load deliveries stored in Supabase — zero fabricated statistics.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1">
          <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
            <TrendingDown className="w-3 h-3 text-emerald-600" />
            Empty Trips Avoided
          </div>
          <div className="text-xl font-extrabold text-slate-900">
            {data.emptyReturnTripsAvoided}
          </div>
          <div className="text-[10px] text-emerald-700">
            {data.returnLoadsActive} active return leg(s)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1">
          <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-teal-600" />
            Return Loads Matched
          </div>
          <div className="text-xl font-extrabold text-slate-900">
            {data.returnLoadsMatched}
          </div>
          <div className="text-[10px] text-slate-500">
            {data.completedShipmentsCount} total delivered
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1">
          <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
            <Route className="w-3 h-3 text-sky-600" />
            Est. Empty km Avoided
          </div>
          <div className="text-xl font-extrabold text-slate-900">
            {data.estimatedEmptyKmAvoided.toLocaleString('en-IN')} km
          </div>
          <div className="text-[10px] text-slate-500">Estimated</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1">
          <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
            <Fuel className="w-3 h-3 text-amber-600" />
            Est. Fuel Saved
          </div>
          <div className="text-xl font-extrabold text-slate-900">
            {data.estimatedFuelSavedLitres.toLocaleString('en-IN')} L
          </div>
          <div className="text-[10px] text-emerald-700">
            ~₹{data.estimatedCostSavedInr.toLocaleString('en-IN')} diesel value
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono uppercase font-bold text-emerald-800">
            Estimated CO₂ Emissions Avoided
          </div>
          <div className="text-2xl font-extrabold text-emerald-900 mt-0.5">
            {data.estimatedCo2SavedKg.toLocaleString('en-IN')} kg CO₂
          </div>
        </div>
        <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
          <Leaf className="w-6 h-6" />
        </div>
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 flex items-start gap-2">
        <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
        <div>
          <div className="font-bold text-slate-700">Calculation Assumptions (Estimates)</div>
          <p className="mt-0.5 leading-relaxed">
            {data.assumptions.note} Truck efficiency: {data.assumptions.avgTruckKmPerLitre} km/L · Emission factor: {data.assumptions.co2KgPerLitreDiesel} kg CO₂/L · Diesel benchmark: ₹{data.assumptions.dieselPriceInrPerLitre}/L.
          </p>
        </div>
      </div>
    </div>
  );
}

export function NotificationCenterPanel({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onOpenReturnLoads,
}: {
  notifications: MarketplaceNotification[];
  unreadCount: number;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenReturnLoads?: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-teal-700" />
          <h3 className="text-sm font-bold text-slate-900">Alerts & Notifications</h3>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
              {unreadCount} unread
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
          >
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-1.5">
          <CheckCircle2 className="w-7 h-7 text-slate-300 mx-auto" />
          <div className="text-xs font-bold text-slate-700">No notifications yet</div>
          <div className="text-[11px] text-slate-500">
            Real-time shipment updates, driver milestones, and AI return-load alerts will appear here.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => {
            const isReturn = n.type === 'RETURN_LOAD_MATCH';
            return (
              <div
                key={n.id}
                className={`rounded-2xl border p-3.5 space-y-1.5 transition-colors ${
                  isReturn
                    ? 'bg-emerald-50/90 border-emerald-400 shadow-xs'
                    : n.isRead
                    ? 'bg-white border-slate-200/80'
                    : 'bg-teal-50/60 border-teal-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {isReturn ? (
                      <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    ) : n.priority === 'HIGH' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    )}
                    <span
                      className={`text-xs font-bold ${
                        isReturn ? 'text-emerald-900' : 'text-slate-900'
                      }`}
                    >
                      {n.title}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {formatDateTime(n.createdAt)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">{n.message}</p>
                <div className="flex items-center gap-2 pt-1">
                  {isReturn && onOpenReturnLoads && (
                    <button
                      type="button"
                      onClick={onOpenReturnLoads}
                      className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Open Return Load Match
                    </button>
                  )}
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(n.id)}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
