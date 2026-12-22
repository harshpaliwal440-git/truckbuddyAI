// Shared logistics domain engine: road distance, realistic ETA, AI return-load
// compatibility scoring, lifecycle state machine, and sustainability constants.

export type ShipmentStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'DRIVER_ASSIGNED'
  | 'DRIVER_ACCEPTED'
  | 'AT_PICKUP'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'CANCELLED';

export type TruckStatus = 'AVAILABLE' | 'ASSIGNED' | 'IN_TRANSIT' | 'MAINTENANCE';
export type DriverStatus = 'AVAILABLE' | 'ASSIGNED' | 'IN_TRANSIT' | 'OFF_DUTY';

export const TRUCK_TYPES = [
  '32ft Multi-Axle Container',
  '20ft Closed Container',
  '24ft Open Body',
  '14ft Mini Truck (Eicher/Canter)',
  '18-Wheeler Trailer (Flatbed)',
  'Reefer (Refrigerated)',
] as const;

export const GOODS_TYPES = [
  'FMCG & Packaged Goods',
  'Pharmaceuticals & Medical',
  'Auto Components & Machinery',
  'Electronics & Appliances',
  'Textiles & Garments',
  'Agricultural Produce',
  'Steel, Cement & Construction',
  'Chemicals & Industrial',
  'General Cargo',
] as const;

/**
 * Documented, configurable sustainability assumptions for heavy Indian road freight.
 * Clearly labeled as estimates in all UI dashboards.
 */
export const SUSTAINABILITY_ASSUMPTIONS = {
  avgTruckKmPerLitre: 3.8, // Typical 20-32ft diesel HCV highway efficiency
  co2KgPerLitreDiesel: 2.68, // IPCC standard diesel combustion factor (kg CO2 / L)
  dieselPriceInrPerLitre: 94, // Indicative Indian diesel benchmark
  roadFactorFromStraightLine: 1.24, // Accounts for NH curvature vs crow-flies distance
  mandatoryRestEveryHrs: 4.5,
  restDurationHrs: 0.5,
  operationalBufferHrs: 1.5,
} as const;

export const SHIPMENT_LIFECYCLE_ORDER: ShipmentStatus[] = [
  'PENDING',
  'ACCEPTED',
  'DRIVER_ASSIGNED',
  'DRIVER_ACCEPTED',
  'AT_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
];

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  DRIVER_ASSIGNED: 'Driver Assigned',
  DRIVER_ACCEPTED: 'Driver Accepted',
  AT_PICKUP: 'At Pickup',
  PICKED_UP: 'Picked Up',
  IN_TRANSIT: 'In Transit',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const DRIVER_NEXT_STATUS: Partial<
  Record<ShipmentStatus, { next: ShipmentStatus; label: string; labelHi: string }>
> = {
  DRIVER_ASSIGNED: {
    next: 'DRIVER_ACCEPTED',
    label: 'Accept Assigned Job',
    labelHi: 'काम स्वीकार करें',
  },
  DRIVER_ACCEPTED: {
    next: 'AT_PICKUP',
    label: 'Mark Arrival at Pickup',
    labelHi: 'पिकअप पर पहुँचे',
  },
  AT_PICKUP: {
    next: 'PICKED_UP',
    label: 'Mark Goods Picked Up',
    labelHi: 'माल पिकअप हो गया',
  },
  PICKED_UP: {
    next: 'IN_TRANSIT',
    label: 'Start Journey (In Transit)',
    labelHi: 'यात्रा शुरू करें',
  },
  IN_TRANSIT: {
    next: 'DELIVERED',
    label: 'Mark Delivery Completed',
    labelHi: 'डिलीवरी पूर्ण करें',
  },
};

const VALID_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  PENDING: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['DRIVER_ASSIGNED', 'CANCELLED'],
  DRIVER_ASSIGNED: ['DRIVER_ACCEPTED', 'DRIVER_ASSIGNED'],
  DRIVER_ACCEPTED: ['AT_PICKUP'],
  AT_PICKUP: ['PICKED_UP'],
  PICKED_UP: ['IN_TRANSIT'],
  IN_TRANSIT: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function isValidStatusTransition(
  from: ShipmentStatus,
  to: ShipmentStatus
): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canCancelShipment(status: ShipmentStatus): boolean {
  return status === 'PENDING' || status === 'ACCEPTED';
}

export function getProgressPercentForStatus(status: ShipmentStatus): number {
  switch (status) {
    case 'PENDING':
      return 5;
    case 'ACCEPTED':
      return 15;
    case 'DRIVER_ASSIGNED':
      return 25;
    case 'DRIVER_ACCEPTED':
      return 35;
    case 'AT_PICKUP':
      return 45;
    case 'PICKED_UP':
      return 58;
    case 'IN_TRANSIT':
      return 78;
    case 'DELIVERED':
      return 100;
    case 'CANCELLED':
      return 0;
  }
}

export interface CityInfo {
  lat: number;
  lng: number;
  label: string;
}

export const INDIA_CITY_COORDS: Record<string, CityInfo> = {
  indore: { lat: 22.7196, lng: 75.8577, label: 'Indore' },
  mumbai: { lat: 19.076, lng: 72.8777, label: 'Mumbai' },
  bhiwandi: { lat: 19.2967, lng: 73.0631, label: 'Bhiwandi' },
  navi_mumbai: { lat: 19.033, lng: 73.0297, label: 'Navi Mumbai' },
  pune: { lat: 18.5204, lng: 73.8567, label: 'Pune' },
  delhi: { lat: 28.6139, lng: 77.209, label: 'Delhi' },
  ncr: { lat: 28.4595, lng: 77.0266, label: 'Delhi NCR' },
  gurgaon: { lat: 28.4595, lng: 77.0266, label: 'Gurugram' },
  gurugram: { lat: 28.4595, lng: 77.0266, label: 'Gurugram' },
  noida: { lat: 28.5355, lng: 77.391, label: 'Noida' },
  ahmedabad: { lat: 23.0225, lng: 72.5714, label: 'Ahmedabad' },
  surat: { lat: 21.1702, lng: 72.8311, label: 'Surat' },
  vadodara: { lat: 22.3072, lng: 73.1812, label: 'Vadodara' },
  rajkot: { lat: 22.3039, lng: 70.8022, label: 'Rajkot' },
  nashik: { lat: 19.9975, lng: 73.7898, label: 'Nashik' },
  dhule: { lat: 20.9042, lng: 74.7749, label: 'Dhule' },
  bhopal: { lat: 23.2599, lng: 77.4126, label: 'Bhopal' },
  ujjain: { lat: 23.1765, lng: 75.7885, label: 'Ujjain' },
  nagpur: { lat: 21.1458, lng: 79.0882, label: 'Nagpur' },
  jaipur: { lat: 26.9124, lng: 75.7873, label: 'Jaipur' },
  bengaluru: { lat: 12.9716, lng: 77.5946, label: 'Bengaluru' },
  bangalore: { lat: 12.9716, lng: 77.5946, label: 'Bengaluru' },
  hyderabad: { lat: 17.385, lng: 78.4867, label: 'Hyderabad' },
  chennai: { lat: 13.0827, lng: 80.2707, label: 'Chennai' },
  kolkata: { lat: 22.5726, lng: 88.3639, label: 'Kolkata' },
  lucknow: { lat: 26.8467, lng: 80.9462, label: 'Lucknow' },
  kanpur: { lat: 26.4499, lng: 80.3319, label: 'Kanpur' },
  patna: { lat: 25.5941, lng: 85.1376, label: 'Patna' },
  chandigarh: { lat: 30.7333, lng: 76.7794, label: 'Chandigarh' },
  coimbatore: { lat: 11.0168, lng: 76.9558, label: 'Coimbatore' },
  kochi: { lat: 9.9312, lng: 76.2673, label: 'Kochi' },
  visakhapatnam: { lat: 17.6868, lng: 83.2185, label: 'Visakhapatnam' },
  pithampur: { lat: 22.6132, lng: 75.6967, label: 'Pithampur' },
};

// Known major highway road distances (km) for higher accuracy than factor estimates
const KNOWN_CORRIDORS: Record<string, { distanceKm: number; highway: string }> = {
  'indore|mumbai': { distanceKm: 592, highway: 'NH-52 / Agra-Bombay Rd' },
  'indore|bhiwandi': { distanceKm: 564, highway: 'NH-52 / Samruddhi Connector' },
  'indore|pune': { distanceKm: 595, highway: 'NH-52 / NH-60' },
  'indore|delhi': { distanceKm: 835, highway: 'NH-52 / Delhi-Mumbai Expwy' },
  'indore|ahmedabad': { distanceKm: 396, highway: 'NH-47' },
  'indore|bhopal': { distanceKm: 194, highway: 'SH-18 / Bhopal-Indore Rd' },
  'indore|nagpur': { distanceKm: 448, highway: 'NH-47 / NH-53' },
  'mumbai|pune': { distanceKm: 152, highway: 'Mumbai-Pune Expressway' },
  'mumbai|delhi': { distanceKm: 1418, highway: 'NH-48 / Delhi-Mumbai Expwy' },
  'mumbai|ahmedabad': { distanceKm: 526, highway: 'NH-48' },
  'mumbai|surat': { distanceKm: 284, highway: 'NH-48' },
  'mumbai|bengaluru': { distanceKm: 984, highway: 'NH-48' },
  'mumbai|hyderabad': { distanceKm: 711, highway: 'NH-65' },
  'mumbai|nagpur': { distanceKm: 818, highway: 'Samruddhi Mahamarg' },
  'delhi|jaipur': { distanceKm: 274, highway: 'NH-48 / NE-4' },
  'delhi|ahmedabad': { distanceKm: 942, highway: 'NH-48' },
  'delhi|lucknow': { distanceKm: 556, highway: 'Yamuna / Agra-Lucknow Expwy' },
  'pune|bengaluru': { distanceKm: 842, highway: 'NH-48' },
  'pune|hyderabad': { distanceKm: 562, highway: 'NH-65' },
  'bengaluru|chennai': { distanceKm: 346, highway: 'NH-44 / NH-48' },
  'bengaluru|hyderabad': { distanceKm: 569, highway: 'NH-44' },
  'ahmedabad|surat': { distanceKm: 266, highway: 'NE-1 / NH-48' },
};

// Cluster nearby satellite industrial hubs (e.g., Bhiwandi/Navi Mumbai ≈ Mumbai, Pithampur ≈ Indore)
const HUB_CLUSTER: Record<string, string> = {
  bhiwandi: 'mumbai',
  'navi mumbai': 'mumbai',
  thane: 'mumbai',
  panvel: 'mumbai',
  pithampur: 'indore',
  dewas: 'indore',
  ujjain: 'indore',
  gurgaon: 'delhi',
  gurugram: 'delhi',
  noida: 'delhi',
  faridabad: 'delhi',
  ghaziabad: 'delhi',
  ncr: 'delhi',
  pimpri: 'pune',
  chakan: 'pune',
  bangalore: 'bengaluru',
};

export function normalizeCityKey(city: string): string {
  const cleaned = city.trim().toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ');
  return cleaned;
}

export function getCanonicalHub(city: string): string {
  const key = normalizeCityKey(city);
  for (const [alias, canonical] of Object.entries(HUB_CLUSTER)) {
    if (key.includes(alias)) return canonical;
  }
  for (const known of Object.keys(INDIA_CITY_COORDS)) {
    const label = known.replace('_', ' ');
    if (key.includes(label)) return label;
  }
  return key;
}

export function resolveCityCoords(city: string): { lat: number; lng: number } {
  const key = normalizeCityKey(city);
  for (const [name, info] of Object.entries(INDIA_CITY_COORDS)) {
    if (key.includes(name.replace('_', ' '))) {
      return { lat: info.lat, lng: info.lng };
    }
  }
  // Fallback center of India if city is custom/rural
  return { lat: 21.1458, lng: 79.0882 };
}

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

export function estimateRoadCorridor(
  originCity: string,
  destinationCity: string
): {
  distanceKm: number;
  highwayTag: string;
  originCoords: { lat: number; lng: number };
  destinationCoords: { lat: number; lng: number };
} {
  const oHub = getCanonicalHub(originCity);
  const dHub = getCanonicalHub(destinationCity);
  const originCoords = resolveCityCoords(originCity);
  const destinationCoords = resolveCityCoords(destinationCity);

  const pairA = `${oHub}|${dHub}`;
  const pairB = `${dHub}|${oHub}`;
  const known = KNOWN_CORRIDORS[pairA] || KNOWN_CORRIDORS[pairB];
  if (known) {
    return {
      distanceKm: known.distanceKm,
      highwayTag: known.highway,
      originCoords,
      destinationCoords,
    };
  }

  const straight = haversineKm(originCoords, destinationCoords);
  const distanceKm = Math.max(
    30,
    Math.round(straight * SUSTAINABILITY_ASSUMPTIONS.roadFactorFromStraightLine)
  );
  return {
    distanceKm,
    highwayTag: 'NH Freight Corridor',
    originCoords,
    destinationCoords,
  };
}

function getAvgTruckSpeedKmh(truckType: string): number {
  const t = truckType.toLowerCase();
  if (t.includes('mini') || t.includes('14ft')) return 50;
  if (t.includes('reefer')) return 44;
  if (t.includes('trailer') || t.includes('18-wheeler')) return 38;
  return 44; // Standard 20-32ft container highway average
}

export interface EtaCalculation {
  distanceKm: number;
  highwayTag: string;
  estimatedDriveHrs: number;
  estimatedRestHrs: number;
  estimatedBufferHrs: number;
  estimatedDurationHrs: number;
  estimatedPickupAt: string;
  etaAt: string;
  remainingHours: number;
  weatherCondition: string;
  weatherRisk: 'LOW' | 'MODERATE' | 'HIGH';
  recommendedRoute: string;
}

export function calculateShipmentEta(input: {
  originCity: string;
  destinationCity: string;
  truckType: string;
  pickupDate: string; // YYYY-MM-DD
  status?: ShipmentStatus;
  weatherRisk?: 'LOW' | 'MODERATE' | 'HIGH';
  weatherCondition?: string;
  distanceOverrideKm?: number;
}): EtaCalculation {
  const corridor = estimateRoadCorridor(input.originCity, input.destinationCity);
  const distanceKm =
    typeof input.distanceOverrideKm === 'number' && input.distanceOverrideKm > 0
      ? Math.round(input.distanceOverrideKm)
      : corridor.distanceKm;

  const avgSpeed = getAvgTruckSpeedKmh(input.truckType);
  const estimatedDriveHrs = Number((distanceKm / avgSpeed).toFixed(1));
  const restStops = Math.floor(
    estimatedDriveHrs / SUSTAINABILITY_ASSUMPTIONS.mandatoryRestEveryHrs
  );
  const estimatedRestHrs = Number(
    (restStops * SUSTAINABILITY_ASSUMPTIONS.restDurationHrs).toFixed(1)
  );

  const weatherRisk = input.weatherRisk || 'LOW';
  const weatherPenalty =
    weatherRisk === 'HIGH' ? 3.0 : weatherRisk === 'MODERATE' ? 1.25 : 0;
  const trafficPenalty = distanceKm > 450 ? 1.0 : 0.5;
  const estimatedBufferHrs = Number(
    (
      SUSTAINABILITY_ASSUMPTIONS.operationalBufferHrs +
      weatherPenalty +
      trafficPenalty
    ).toFixed(1)
  );
  const estimatedDurationHrs = Number(
    (estimatedDriveHrs + estimatedRestHrs + estimatedBufferHrs).toFixed(1)
  );

  // Schedule pickup at 08:00 IST on the chosen pickup date
  const parsedDate = new Date(`${input.pickupDate}T08:00:00+05:30`);
  const pickupTime = Number.isNaN(parsedDate.getTime())
    ? new Date(Date.now() + 2 * 60 * 60 * 1000)
    : parsedDate;
  const etaDate = new Date(
    pickupTime.getTime() + estimatedDurationHrs * 60 * 60 * 1000
  );

  const progress = getProgressPercentForStatus(input.status || 'PENDING');
  const remainingHours =
    input.status === 'DELIVERED' || input.status === 'CANCELLED'
      ? 0
      : Number((estimatedDurationHrs * ((100 - progress) / 100)).toFixed(1));

  return {
    distanceKm,
    highwayTag: corridor.highwayTag,
    estimatedDriveHrs,
    estimatedRestHrs,
    estimatedBufferHrs,
    estimatedDurationHrs,
    estimatedPickupAt: pickupTime.toISOString(),
    etaAt: etaDate.toISOString(),
    remainingHours,
    weatherCondition:
      input.weatherCondition ||
      (weatherRisk === 'HIGH'
        ? 'Heavy Rain / Ghat Alert'
        : weatherRisk === 'MODERATE'
        ? 'Light Showers / Partly Cloudy'
        : 'Clear / Standard Conditions'),
    weatherRisk,
    recommendedRoute: `Estimated via ${corridor.highwayTag} (${distanceKm} km)`,
  };
}

export interface SustainabilityCalculation {
  emptyKmAvoided: number;
  fuelSavedLitres: number;
  co2SavedKg: number;
  estimatedCostSavedInr: number;
}

export function calculateSustainabilityForReturnLeg(
  returnDistanceKm: number
): SustainabilityCalculation {
  const emptyKmAvoided = Math.max(0, Math.round(returnDistanceKm));
  const fuelSavedLitres = Number(
    (emptyKmAvoided / SUSTAINABILITY_ASSUMPTIONS.avgTruckKmPerLitre).toFixed(1)
  );
  const co2SavedKg = Number(
    (fuelSavedLitres * SUSTAINABILITY_ASSUMPTIONS.co2KgPerLitreDiesel).toFixed(1)
  );
  const estimatedCostSavedInr = Math.round(
    fuelSavedLitres * SUSTAINABILITY_ASSUMPTIONS.dieselPriceInrPerLitre
  );
  return { emptyKmAvoided, fuelSavedLitres, co2SavedKg, estimatedCostSavedInr };
}

export interface ReturnMatchCandidateInput {
  outbound: {
    id: string;
    shipmentCode: string;
    pickupCity: string;
    destinationCity: string;
    destinationCoords: { lat: number; lng: number };
    pickupCoords: { lat: number; lng: number };
    truckType: string;
    weightTons: number;
    pickupDate: string;
    etaAt: string | null;
    status: ShipmentStatus;
  };
  candidate: {
    id: string;
    shipmentCode: string;
    pickupCity: string;
    destinationCity: string;
    pickupCoords: { lat: number; lng: number };
    destinationCoords: { lat: number; lng: number };
    truckType: string;
    weightTons: number;
    budgetInr: number;
    pickupDate: string;
    distanceKm: number;
  };
  truckCapacityTons?: number;
  hasAvailableTruck?: boolean;
  hasAvailableDriver?: boolean;
}

export interface ReturnMatchScoreResult {
  isMatch: boolean;
  score: number;
  deadheadKm: number;
  matchReason: string;
  breakdown: {
    routeReversal: number;
    truckType: number;
    capacity: number;
    schedule: number;
    availability: number;
  };
}

function truckTypeCompatible(a: string, b: string): boolean {
  const na = a.toLowerCase();
  const nb = b.toLowerCase();
  if (na === nb) return true;
  if (na.includes('container') && nb.includes('container')) return true;
  if (na.includes('open') && nb.includes('open')) return true;
  if (na.includes('trailer') && nb.includes('trailer')) return true;
  return false;
}

/**
 * Evaluates whether a real available shipment is a compatible return load
 * for an outgoing shipment (e.g., Outbound: Indore → Mumbai, Return: Mumbai → Indore).
 */
export function scoreReturnLoadCompatibility(
  input: ReturnMatchCandidateInput
): ReturnMatchScoreResult {
  const { outbound, candidate } = input;
  const outPickupHub = getCanonicalHub(outbound.pickupCity);
  const outDropHub = getCanonicalHub(outbound.destinationCity);
  const candPickupHub = getCanonicalHub(candidate.pickupCity);
  const candDropHub = getCanonicalHub(candidate.destinationCity);

  // Deadhead = distance from outgoing drop-off to candidate return pickup
  const deadheadStraight = haversineKm(
    outbound.destinationCoords,
    candidate.pickupCoords
  );
  const deadheadKm = Number((deadheadStraight * 1.18).toFixed(1));

  // Reverse drop proximity = distance from candidate return drop to outgoing origin
  const returnDropGapKm =
    haversineKm(candidate.destinationCoords, outbound.pickupCoords) * 1.18;

  // 1. Route reversal score (max 40)
  let routeReversal = 0;
  const exactPickupMatch = outDropHub === candPickupHub;
  const exactDropMatch = outPickupHub === candDropHub;

  if (exactPickupMatch && exactDropMatch) {
    routeReversal = 40;
  } else if (exactPickupMatch && returnDropGapKm <= 160) {
    routeReversal = 33;
  } else if (deadheadKm <= 80 && exactDropMatch) {
    routeReversal = 34;
  } else if (deadheadKm <= 110 && returnDropGapKm <= 180) {
    routeReversal = 26;
  } else {
    // Not an opposite-direction return corridor
    return {
      isMatch: false,
      score: 0,
      deadheadKm,
      matchReason: 'Not an opposite-direction return corridor.',
      breakdown: {
        routeReversal: 0,
        truckType: 0,
        capacity: 0,
        schedule: 0,
        availability: 0,
      },
    };
  }

  // 2. Truck type compatibility (max 20)
  let truckType = 0;
  if (outbound.truckType.toLowerCase() === candidate.truckType.toLowerCase()) {
    truckType = 20;
  } else if (truckTypeCompatible(outbound.truckType, candidate.truckType)) {
    truckType = 16;
  } else {
    truckType = 8;
  }

  // 3. Capacity compatibility (max 15)
  const cap = input.truckCapacityTons ?? Math.max(outbound.weightTons, 18);
  let capacity = 0;
  if (candidate.weightTons <= cap) {
    capacity = 15;
  } else if (candidate.weightTons <= cap * 1.15) {
    capacity = 8;
  } else {
    capacity = 2;
  }

  // 4. Schedule compatibility (max 15)
  let schedule = 10;
  const candPickupMs = Date.parse(`${candidate.pickupDate}T08:00:00+05:30`);
  const outEtaMs = outbound.etaAt
    ? Date.parse(outbound.etaAt)
    : Date.parse(`${outbound.pickupDate}T20:00:00+05:30`);
  if (!Number.isNaN(candPickupMs) && !Number.isNaN(outEtaMs)) {
    const diffDays = (candPickupMs - outEtaMs) / (1000 * 60 * 60 * 24);
    if (diffDays >= -0.5 && diffDays <= 3) schedule = 15;
    else if (diffDays > 3 && diffDays <= 7) schedule = 12;
    else if (diffDays >= -2 && diffDays < -0.5) schedule = 10;
    else schedule = 7;
  }

  // 5. Truck & Driver availability (max 10)
  let availability = 5;
  if (outbound.status === 'DELIVERED') {
    availability = input.hasAvailableTruck !== false ? 10 : 6;
  } else if (input.hasAvailableTruck !== false && input.hasAvailableDriver !== false) {
    availability = 9;
  } else if (input.hasAvailableTruck !== false || input.hasAvailableDriver !== false) {
    availability = 7;
  }

  const score = Math.min(
    100,
    routeReversal + truckType + capacity + schedule + availability
  );
  const reasons: string[] = [];
  if (exactPickupMatch && exactDropMatch) {
    reasons.push(`Exact reverse route (${candidate.pickupCity} → ${candidate.destinationCity})`);
  } else {
    reasons.push(`Nearby corridor match (${deadheadKm} km deadhead from drop)`);
  }
  if (truckType >= 16) reasons.push('Compatible truck type');
  if (capacity === 15) reasons.push(`Fits within ${cap}T capacity`);
  if (outbound.status === 'DELIVERED') reasons.push('Truck completing outbound delivery');

  return {
    isMatch: score >= 55,
    score,
    deadheadKm,
    matchReason: reasons.join(' · '),
    breakdown: {
      routeReversal,
      truckType,
      capacity,
      schedule,
      availability,
    },
  };
}

export function generateShipmentCode(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `TB-${year}-${rand}`;
}
