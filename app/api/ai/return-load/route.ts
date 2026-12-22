import { GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      truck,
      availableReturnLoads = [],
      customOrigin,
      customDestination,
      deliveryStatus,
    } = body;

    const pointA = customOrigin || truck?.originCity || 'Indore';
    const pointB = customDestination || truck?.destinationCity || 'Mumbai';
    const truckType = truck?.truckType || '32ft Multi-Axle Container';
    const capacityTons = truck?.capacityTons || 18;
    const vehicleNumber = truck?.vehicleNumber || 'MP 09 HH 8821';

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return NextResponse.json(
        buildDeterministicPrediction(
          pointA,
          pointB,
          vehicleNumber,
          truckType,
          capacityTons,
          availableReturnLoads
        )
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `You are the AI Return Load & Backhaul Optimization Engine for TruckBuddy, an Indian freight dispatch platform for Transporters, Shippers, and Drivers.

Outbound Delivery Context:
- Truck: ${vehicleNumber} (${truckType}, ${capacityTons}T capacity)
- Transporter: ${truck?.transporterName || 'Malwa Express Fleet Co.'}
- Outbound Journey: Point A (${pointA}) -> Point B (${pointB})
- Current Status: ${deliveryStatus || truck?.status || 'Completing delivery / Halted en route'}
- Current Location: ${truck?.currentLocationName || pointB}
- Outbound Freight Earned: ₹${truck?.freightAmountInr || 48500}

Candidate Return Loads waiting in/near ${pointB} heading back to ${pointA} or nearby corridor hubs:
${JSON.stringify(availableReturnLoads, null, 2)}

Task:
1. Analyze how completing the delivery from ${pointA} to ${pointB} positions this truck for priority return load notification from ${pointB} (or nearby satellite hubs within 35km) back to ${pointA} (or nearby industrial estates).
2. Generate a priority notification headline and concise executive briefing explaining why this transporter is notified FIRST before open-market brokers.
3. Evaluate and rank ONLY the real candidate return loads listed above. NEVER invent, fabricate, or create fictional shipments, companies, or load IDs. If the candidate list is empty, return an empty recommendations array and explain that no real return loads are currently posted on ${pointB} -> ${pointA}.
4. Provide weather & flood corridor guidance for the return leg (${pointB} -> ${pointA}) so the driver avoids waterlogging or ghat bottlenecks.
5. Calculate estimated round-trip efficiency metrics ONLY from actual matching candidate loads (return 0 for all metrics if candidate list is empty).`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            priorityHeadline: {
              type: Type.STRING,
              description:
                'Short, punchy priority alert headline notifying the transporter first.',
            },
            executiveBriefing: {
              type: Type.STRING,
              description:
                '2-sentence analysis of the Point B to Point A backhaul match and turnaround timing.',
            },
            weatherReturnAdvisory: {
              type: Type.STRING,
              description:
                'Specific highway and weather/flood avoidance recommendation for the return journey.',
            },
            efficiencyMetrics: {
              type: Type.OBJECT,
              properties: {
                deadheadKmSaved: { type: Type.NUMBER },
                estimatedNetProfitBoostInr: { type: Type.NUMBER },
                roundTripUtilizationPercent: { type: Type.NUMBER },
                fuelSavedLitres: { type: Type.NUMBER },
              },
              required: [
                'deadheadKmSaved',
                'estimatedNetProfitBoostInr',
                'roundTripUtilizationPercent',
                'fuelSavedLitres',
              ],
            },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  loadId: { type: Type.STRING },
                  pickupCityAndHub: { type: Type.STRING },
                  dropCityAndHub: { type: Type.STRING },
                  isNearbyHubMatch: {
                    type: Type.BOOLEAN,
                    description:
                      'True if pickup or drop is a nearby satellite industrial hub along the corridor.',
                  },
                  shipperCompany: { type: Type.STRING },
                  cargoMaterial: { type: Type.STRING },
                  weightTons: { type: Type.NUMBER },
                  offeredRateInr: { type: Type.NUMBER },
                  deadheadKmFromDrop: { type: Type.NUMBER },
                  matchScore: { type: Type.NUMBER },
                  turnaroundWindow: { type: Type.STRING },
                  whyNotifiedFirst: { type: Type.STRING },
                  recommendedHighway: { type: Type.STRING },
                },
                required: [
                  'loadId',
                  'pickupCityAndHub',
                  'dropCityAndHub',
                  'isNearbyHubMatch',
                  'shipperCompany',
                  'cargoMaterial',
                  'weightTons',
                  'offeredRateInr',
                  'deadheadKmFromDrop',
                  'matchScore',
                  'turnaroundWindow',
                  'whyNotifiedFirst',
                  'recommendedHighway',
                ],
              },
            },
          },
          required: [
            'priorityHeadline',
            'executiveBriefing',
            'weatherReturnAdvisory',
            'efficiencyMetrics',
            'recommendations',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return NextResponse.json({
      ...parsed,
      source: 'gemini-2.5-flash',
      analyzedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      buildDeterministicPrediction(
        'Indore',
        'Mumbai',
        'MP 09 HH 8821',
        '32ft Multi-Axle Container',
        18,
        []
      )
    );
  }
}

function buildDeterministicPrediction(
  pointA: string,
  pointB: string,
  vehicleNumber: string,
  truckType: string,
  capacityTons: number,
  availableLoads: unknown[]
) {
  const realLoads = Array.isArray(availableLoads)
    ? (availableLoads as Array<Record<string, unknown>>)
    : [];

  const recommendations = realLoads.map((l, idx) => ({
    loadId: String(l.id ?? `RET-${idx + 1}`),
    pickupCityAndHub: `${String(l.originCity ?? pointB)} · ${String(l.originHub ?? 'Pickup Hub')}`,
    dropCityAndHub: `${String(l.destinationCity ?? pointA)} · ${String(l.destinationHub ?? 'Delivery Hub')}`,
    isNearbyHubMatch: idx > 0,
    shipperCompany: String(l.shipperCompany ?? 'Shipper'),
    cargoMaterial: String(l.material ?? 'Freight Cargo'),
    weightTons: Number(l.weightTons ?? 0),
    offeredRateInr: Number(l.offeredRateInr ?? 0),
    deadheadKmFromDrop: Number(l.deadheadKmFromDrop ?? 0),
    matchScore: Number(l.aiMatchScore ?? 95),
    turnaroundWindow: String(l.pickupWindow ?? 'Ready for pickup'),
    whyNotifiedFirst: String(
      l.aiPredictiveNote ?? `Posted return load for ${pointB} → ${pointA}.`
    ),
    recommendedHighway: 'Recommended corridor route',
  }));

  if (recommendations.length === 0) {
    return {
      priorityHeadline: `No return loads posted yet for ${pointB} → ${pointA}`,
      executiveBriefing: `Your ${truckType} (${vehicleNumber}, ${capacityTons}T) currently has zero posted return loads on ${pointB} → ${pointA}. New return loads will appear here only when posted.`,
      weatherReturnAdvisory: `Corridor monitoring ready for ${pointB} → ${pointA}.`,
      efficiencyMetrics: {
        deadheadKmSaved: 0,
        estimatedNetProfitBoostInr: 0,
        roundTripUtilizationPercent: 0,
        fuelSavedLitres: 0,
      },
      recommendations: [],
      source: 'deterministic-empty',
      analyzedAt: new Date().toISOString(),
    };
  }

  return {
    priorityHeadline: `${recommendations.length} Posted Return Load${recommendations.length === 1 ? '' : 's'} for ${pointB} → ${pointA}`,
    executiveBriefing: `Showing only posted return loads matched for ${vehicleNumber} (${pointA} → ${pointB} outbound).`,
    weatherReturnAdvisory: `Verify live weather checkpoints before departing ${pointB} toward ${pointA}.`,
    efficiencyMetrics: {
      deadheadKmSaved: 0,
      estimatedNetProfitBoostInr: 0,
      roundTripUtilizationPercent: 0,
      fuelSavedLitres: 0,
    },
    recommendations,
    source: 'posted-loads-only',
    analyzedAt: new Date().toISOString(),
  };
}
