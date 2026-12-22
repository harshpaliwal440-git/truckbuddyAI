import type {
  ShipmentStatus,
  TruckStatus,
  DriverStatus,
} from '@/lib/logistics-engine.ts';

export interface MarketplaceTruck {
  id: string;
  transporterUid: string;
  registrationNumber: string;
  truckType: string;
  capacityTons: number;
  currentCity: string;
  status: TruckStatus;
  mileageKmPerLitre: number;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceDriver {
  id: string;
  transporterUid: string;
  driverUid: string;
  fullName: string;
  phone: string;
  email: string;
  licenseNumber: string;
  experienceYears: number;
  homeCity: string;
  rating: number;
  status: DriverStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ShipmentStatusEvent {
  id: number;
  shipmentId: string;
  fromStatus: string | null;
  toStatus: ShipmentStatus;
  changedByUid: string;
  changedByRole: string;
  changedByName: string;
  note: string;
  createdAt: string;
}

export interface MarketplaceShipment {
  id: string;
  shipmentCode: string;
  shipperUid: string;
  shipperName: string;
  shipperCompany: string;
  shipperPhone: string;
  transporterUid: string | null;
  transporterName: string;
  driverUid: string | null;
  driverName: string;
  truckId: string | null;
  truckRegistration: string;
  pickupCity: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  destinationCity: string;
  destinationAddress: string;
  destinationLat: number;
  destinationLng: number;
  goodsType: string;
  weightTons: number;
  truckType: string;
  budgetInr: number;
  pickupDate: string;
  instructions: string;
  status: ShipmentStatus;
  isReturnLoad: boolean;
  parentShipmentId: string | null;
  distanceKm: number;
  highwayTag: string;
  estimatedDurationHrs: number;
  estimatedDriveHrs: number;
  estimatedRestHrs: number;
  estimatedBufferHrs: number;
  estimatedPickupAt: string | null;
  etaAt: string | null;
  weatherCondition: string;
  weatherRisk: 'LOW' | 'MODERATE' | 'HIGH';
  recommendedRoute: string;
  deliveryProofNote: string;
  deliveryProofAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
  history?: ShipmentStatusEvent[];
}

export interface ReturnLoadMatchRecord {
  id: string;
  outboundShipmentId: string;
  returnShipmentId: string;
  transporterUid: string;
  truckId: string | null;
  driverUid: string | null;
  matchScore: number;
  compatibilityBreakdown: {
    routeReversal?: number;
    truckType?: number;
    capacity?: number;
    schedule?: number;
    availability?: number;
  };
  estimatedReturnDistanceKm: number;
  deadheadKm: number;
  expectedEarningsInr: number;
  estimatedFuelSavedLitres: number;
  estimatedCo2SavedKg: number;
  matchReason: string;
  status: 'ALERTED' | 'ACCEPTED' | 'REJECTED' | 'COMPLETED';
  createdAt: string;
  respondedAt: string | null;
  outboundShipment?: MarketplaceShipment | null;
  returnShipment?: MarketplaceShipment | null;
}

export interface MarketplaceNotification {
  id: string;
  recipientUid: string;
  recipientRole: 'shipper' | 'transporter' | 'driver';
  type: string;
  priority: 'HIGH' | 'NORMAL';
  title: string;
  message: string;
  shipmentId: string | null;
  returnMatchId: string | null;
  metadata: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
}

export interface SustainabilitySummary {
  emptyReturnTripsAvoided: number;
  returnLoadsMatched: number;
  returnLoadsActive: number;
  estimatedEmptyKmAvoided: number;
  estimatedFuelSavedLitres: number;
  estimatedCo2SavedKg: number;
  estimatedCostSavedInr: number;
  completedShipmentsCount: number;
  assumptions: {
    avgTruckKmPerLitre: number;
    co2KgPerLitreDiesel: number;
    dieselPriceInrPerLitre: number;
    isEstimate: boolean;
    note: string;
  };
}
