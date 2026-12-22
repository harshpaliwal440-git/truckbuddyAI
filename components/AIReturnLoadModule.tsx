'use client';

import React, { useState, useEffect } from 'react';
import { TruckTelemetry, ReturnLoadOffer } from '@/lib/freight-data';
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Building2,
} from 'lucide-react';

export interface AIPredictionResult {
  priorityHeadline: string;
  executiveBriefing: string;
  weatherReturnAdvisory: string;
  efficiencyMetrics: {
    deadheadKmSaved: number;
    estimatedNetProfitBoostInr: number;
    roundTripUtilizationPercent: number;
    fuelSavedLitres: number;
  };
  recommendations: Array<{
    loadId: string;
    pickupCityAndHub: string;
    dropCityAndHub: string;
    isNearbyHubMatch: boolean;
    shipperCompany: string;
    cargoMaterial: string;
    weightTons: number;
    offeredRateInr: number;
    deadheadKmFromDrop: number;
    matchScore: number;
    turnaroundWindow: string;
    whyNotifiedFirst: string;
    recommendedHighway: string;
  }>;
  source?: string;
  analyzedAt?: string;
}

interface AIReturnLoadModuleProps {
  truck: TruckTelemetry | null;
  returnLoads: ReturnLoadOffer[];
  bookedLoadIds: string[];
  onBookReturnLoad: (loadInfo: {
    id: string;
    routeLabel: string;
    rateInr: number;
    shipper: string;
  }) => void;
  ridesUsed: number;
  isSubscribed: boolean;
}

export default function AIReturnLoadModule({
  truck,
  returnLoads,
  bookedLoadIds,
  onBookReturnLoad,
}: AIReturnLoadModuleProps) {
  const [pointA, setPointA] = useState(truck?.originCity || '');
  const [pointB, setPointB] = useState(truck?.destinationCity || '');
  const [loadingAI, setLoadingAI] = useState(false);
  const [prediction, setPrediction] = useState<AIPredictionResult | null>(null);

  useEffect(() => {
    if (!truck) return;
    setPointA(truck.originCity);
    setPointB(truck.destinationCity);
    if (returnLoads.length > 0) {
      void runAIPrediction(truck.originCity, truck.destinationCity);
    } else {
      setPrediction(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [truck?.id, returnLoads.length]);

  async function runAIPrediction(originOverride?: string, destOverride?: string) {
    if (returnLoads.length === 0) {
      setPrediction(null);
      return;
    }
    const a = originOverride || pointA;
    const b = destOverride || pointB;
    setLoadingAI(true);
    try {
      const res = await fetch('/api/ai/return-load', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          truck,
          availableReturnLoads: returnLoads,
          customOrigin: a,
          customDestination: b,
          deliveryStatus:
            truck && truck.progressPercent >= 100
              ? `COMPLETED AT ${b.toUpperCase()}`
              : `${truck?.progressPercent ?? 0}% en route`,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPrediction(data);
      }
    } catch {
      // Fallback to showing posted returnLoads directly
    } finally {
      setLoadingAI(false);
    }
  }

  const recommendations =
    returnLoads.length === 0
      ? []
      : prediction?.recommendations && prediction.recommendations.length > 0
      ? prediction.recommendations
      : returnLoads.map((l, idx) => ({
          loadId: l.id,
          pickupCityAndHub: `${l.originCity} · ${l.originHub}`,
          dropCityAndHub: `${l.destinationCity} · ${l.destinationHub}`,
          isNearbyHubMatch: idx > 0,
          shipperCompany: l.shipperCompany,
          cargoMaterial: l.material,
          weightTons: l.weightTons,
          offeredRateInr: l.offeredRateInr,
          deadheadKmFromDrop: l.deadheadKmFromDrop,
          matchScore: l.aiMatchScore,
          turnaroundWindow: l.pickupWindow,
          whyNotifiedFirst: l.aiPredictiveNote,
          recommendedHighway: 'Recommended corridor route',
        }));

  return (
    <div className="space-y-4">
      {/* Mobile AI Corridor Card */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30 font-mono text-[10px] font-semibold">
            <Sparkles className="w-3 h-3" />
            <span>RETURN LOADS (SEPARATE)</span>
          </span>
          <span className="text-[11px] text-slate-300 font-mono">
            {truck?.vehicleNumber || `${returnLoads.length} Posted`}
          </span>
        </div>

        <div>
          <h3 className="text-sm font-bold text-white">
            {pointA && pointB
              ? `Return Corridor: ${pointB} → ${pointA}`
              : 'Posted Return Loads Only'}
          </h3>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            {returnLoads.length === 0
              ? 'No pre-generated return loads are shown. Only return loads that are posted will appear here.'
              : prediction?.executiveBriefing ||
                `Showing ${returnLoads.length} posted return load${returnLoads.length === 1 ? '' : 's'}.`}
          </p>
        </div>

        {returnLoads.length > 0 && (
          <>
            {/* Mobile Route Pair Input + Refresh */}
            <div className="flex items-center gap-2 pt-1">
              <div className="flex-1 flex items-center bg-slate-800 border border-slate-700 rounded-xl px-3 h-11 text-xs">
                <input
                  type="text"
                  value={pointA}
                  onChange={(e) => setPointA(e.target.value)}
                  className="w-full bg-transparent text-white font-semibold focus:outline-none"
                  placeholder="Origin"
                />
                <ArrowRight className="w-3.5 h-3.5 text-teal-400 mx-1.5 shrink-0" />
                <input
                  type="text"
                  value={pointB}
                  onChange={(e) => setPointB(e.target.value)}
                  className="w-full bg-transparent text-white font-semibold focus:outline-none text-right"
                  placeholder="Dest"
                />
              </div>
              <button
                onClick={() => runAIPrediction(pointA, pointB)}
                disabled={loadingAI}
                className="h-11 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-[0.98]"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingAI ? 'animate-spin' : ''}`}
                />
                <span>{loadingAI ? '...' : 'Scan'}</span>
              </button>
            </div>

            {/* 3 Compact Mobile KPI Pills */}
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2 rounded-xl bg-slate-800/90">
                <div className="text-[10px] text-slate-400">SAVED KMS</div>
                <div className="text-xs font-bold font-mono text-white mt-0.5">
                  {prediction?.efficiencyMetrics?.deadheadKmSaved ?? 0} km
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/90">
                <div className="text-[10px] text-slate-400">NET PROFIT</div>
                <div className="text-xs font-bold font-mono text-teal-300 mt-0.5">
                  +₹
                  {(
                    prediction?.efficiencyMetrics?.estimatedNetProfitBoostInr ?? 0
                  ).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/90">
                <div className="text-[10px] text-slate-400">DIESEL SAVED</div>
                <div className="text-xs font-bold font-mono text-white mt-0.5">
                  {prediction?.efficiencyMetrics?.fuelSavedLitres ?? 0} L
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Empty State or Posted Return Load Stack */}
      {recommendations.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center space-y-1.5">
          <div className="text-sm font-bold text-slate-800">
            No return loads available yet
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Return loads are kept completely separate from regular shipments and will only appear here once posted.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {recommendations.map((rec, idx) => {
            const isBooked = bookedLoadIds.includes(rec.loadId);
            const isTop = idx === 0;

            return (
              <div
                key={rec.loadId}
                className={`rounded-2xl border p-4 space-y-3 transition-all ${
                  isBooked
                    ? 'bg-emerald-50/50 border-emerald-300'
                    : isTop
                    ? 'bg-white border-2 border-teal-700 shadow-xs'
                    : 'bg-white border-slate-200/90'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                      isTop
                        ? 'bg-teal-50 text-teal-800 border border-teal-200'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {rec.isNearbyHubMatch ? 'NEARBY HUB' : 'RETURN LOAD'}
                  </span>
                  <span className="font-mono text-xs font-bold text-teal-700">
                    {rec.matchScore}% Match
                  </span>
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {rec.pickupCityAndHub.split('(')[0]} →{' '}
                    {rec.dropCityAndHub.split('·')[0]}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>{rec.shipperCompany}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 font-mono text-center">
                  <div>
                    <div className="text-[10px] text-slate-400">RATE</div>
                    <div className="text-xs font-bold text-slate-900">
                      ₹{rec.offeredRateInr.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">DEADHEAD</div>
                    <div className="text-xs font-bold text-teal-700">
                      {rec.deadheadKmFromDrop} km
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">WEIGHT</div>
                    <div className="text-xs font-bold text-slate-900">
                      {rec.weightTons}T
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600">
                  {rec.cargoMaterial} ·{' '}
                  <span className="font-medium">{rec.turnaroundWindow}</span>
                </div>

                <button
                  onClick={() =>
                    onBookReturnLoad({
                      id: rec.loadId,
                      routeLabel: `${rec.pickupCityAndHub.split('·')[0].trim()} → ${rec.dropCityAndHub.split('·')[0].trim()}`,
                      rateInr: rec.offeredRateInr,
                      shipper: rec.shipperCompany,
                    })
                  }
                  disabled={isBooked}
                  className={`w-full min-h-[44px] py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-transform active:scale-[0.98] cursor-pointer ${
                    isBooked
                      ? 'bg-emerald-600 text-white'
                      : isTop
                      ? 'bg-teal-700 hover:bg-teal-800 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {isBooked ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Return Load Booked</span>
                    </>
                  ) : (
                    <>
                      <span>
                        Accept Return Load · ₹
                        {rec.offeredRateInr.toLocaleString('en-IN')}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
