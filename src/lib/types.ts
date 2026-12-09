export type AgentName =
  | "SENTINEL"
  | "SCOUT"
  | "PATHFINDER"
  | "FLEET"
  | "COMMANDER"
  | "OPERATOR";

export type TargetAgentName = AgentName | "NETWORK";

export type SeverityLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export type ResourceType = "WATER" | "MEDICAL" | "FOOD" | "SHELTER" | "FUEL";

export type VehicleType =
  | "HEAVY_TRUCK"
  | "ALL_TERRAIN_4X4"
  | "MEDICAL_DRONE"
  | "RESCUE_BOAT";

export type VehicleStatus =
  | "IDLE"
  | "EN_ROUTE"
  | "REROUTING"
  | "DELIVERED"
  | "DISABLED";

export interface LatLng {
  lat: number;
  lng: number;
  nodeId?: string;
  label?: string;
}

export interface RerouteHistoryEntry {
  timestamp: string;
  reason: string;
  hazardName: string;
  etaDeltaMin: number;
  oldWaypointsCount: number;
  newWaypointsCount: number;
}

export interface SimulationStateDTO {
  id: string;
  scenarioKey: string;
  scenarioName: string;
  locationName: string;
  centerLat: number;
  centerLng: number;
  isRunning: boolean;
  speedMultiplier: number;
  tickCount: number;
  blockedRoutesAvoided: number;
  autonomousReroutes: number;
  deliveriesCompleted: number;
  avgEtaMinutes: number;
  geminiEnabled: boolean;
  updatedAt: string;
}

export interface SupplierDTO {
  id: string;
  code: string;
  name: string;
  type: string;
  lat: number;
  lng: number;
  waterStock: number;
  medicalStock: number;
  foodStock: number;
  shelterStock: number;
  fuelStock: number;
  leadTimeMin: number;
  status: string;
}

export interface ReliefZoneDTO {
  id: string;
  code: string;
  name: string;
  type: string;
  lat: number;
  lng: number;
  population: number;
  vulnerableCount: number;
  urgency: string;
  timeToDepletionMin: number;
  waterNeed: number;
  medicalNeed: number;
  foodNeed: number;
  shelterNeed: number;
  fuelNeed: number;
  waterDelivered: number;
  medicalDelivered: number;
  foodDelivered: number;
  shelterDelivered: number;
  fuelDelivered: number;
}

export interface VehicleDTO {
  id: string;
  callsign: string;
  name: string;
  type: VehicleType | string;
  status: VehicleStatus | string;
  lat: number;
  lng: number;
  fuelPct: number;
  speedKmh: number;
  capacityUnits: number;
  driverName: string;
  activeOrderId: string | null;
  cargoSummary: string;
  route: LatLng[];
  originalRoute: LatLng[];
  waypointIndex: number;
  segmentProgress: number;
  etaMinutes: number;
  rerouteCount: number;
  rerouteHistory: RerouteHistoryEntry[];
}

export interface HazardZoneDTO {
  id: string;
  code: string;
  name: string;
  type: string;
  severity: string;
  polygon: LatLng[];
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  waterDepthM: number;
  active: boolean;
  detectedBy: string;
  createdAt: string;
}

export interface DispatchOrderDTO {
  id: string;
  orderCode: string;
  supplierId: string;
  reliefZoneId: string;
  vehicleId: string | null;
  resourceType: string;
  quantity: number;
  priorityScore: number;
  status: string;
  hitlRequired: boolean;
  hitlReason: string | null;
  hitlDecision: string | null;
  createdAt: string;
  deliveredAt: string | null;
  supplierName?: string;
  reliefZoneName?: string;
  vehicleCallsign?: string;
}

export interface AgentLogDTO {
  id: string;
  fromAgent: string;
  toAgent: string;
  eventType: string;
  severity: string;
  message: string;
  reasoning: string | null;
  aiPowered: boolean;
  metadataJson: string;
  createdAt: string;
}

export interface TelemetrySnapshotDTO {
  id: string;
  tick: number;
  unmetDemand: number;
  fulfilledUnits: number;
  activeFleet: number;
  avgEta: number;
  reroutesSaved: number;
  createdAt: string;
}

export interface CommandCenterSnapshot {
  simulation: SimulationStateDTO;
  suppliers: SupplierDTO[];
  reliefZones: ReliefZoneDTO[];
  vehicles: VehicleDTO[];
  hazards: HazardZoneDTO[];
  dispatches: DispatchOrderDTO[];
  logs: AgentLogDTO[];
  telemetry: TelemetrySnapshotDTO[];
  kpis: {
    activeReliefZones: number;
    criticalZones: number;
    unmetCriticalDemand: number;
    activeFleetInTransit: number;
    blockedRoutesAvoided: number;
    avgDeliveryEta: number;
    fulfillmentRatePct: number;
  };
}
