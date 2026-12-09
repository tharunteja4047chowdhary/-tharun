import {
  haversineKm,
  offsetLatLng,
  routeDistanceKm,
  segmentIntersectsPolygon,
} from "./geo";
import { HazardZoneDTO, LatLng } from "./types";

export interface RoadNodeTemplate {
  id: string;
  label: string;
  eastKm: number;
  northKm: number;
  corridor: string;
}

export interface RoadNode {
  id: string;
  label: string;
  lat: number;
  lng: number;
  corridor: string;
}

export interface RoadEdge {
  from: string;
  to: string;
  name: string;
  speedLimitKmh: number;
  floodProne?: boolean;
  bridge?: boolean;
}

export const DEFAULT_CENTER = { lat: 37.766, lng: -122.435 };

/**
 * 22-node multi-corridor metro graph expressed in km offsets from any operational center.
 * When centered at (37.766, -122.435), aligns with San Francisco Bayfront arteries.
 */
export const ROAD_NODE_TEMPLATES: RoadNodeTemplate[] = [
  { id: "N_PORT", label: "North Maritime / Port Terminal", eastKm: 2.75, northKm: 4.45, corridor: "Waterfront" },
  { id: "N_MARINA", label: "North Bayfront Causeway", eastKm: 0.05, northKm: 4.05, corridor: "Bayfront" },
  { id: "N_PRESIDIO", label: "Northwest Gate & Airfield", eastKm: -2.05, northKm: 3.60, corridor: "Hwy 1" },
  { id: "N_RICHMOND", label: "West Reserve Hub", eastKm: -4.15, northKm: 1.60, corridor: "Geary" },
  { id: "N_SUNSET", label: "West Coastal Evac Zone", eastKm: -5.20, northKm: -0.72, corridor: "Coastal Hwy" },
  { id: "N_PARKSIDE", label: "Southwest Arterial", eastKm: -3.55, northKm: -2.60, corridor: "Hwy 1" },
  { id: "N_MERCED", label: "Southwest Staging Camp", eastKm: -3.80, northKm: -4.40, corridor: "Skyline" },
  { id: "N_GEARY", label: "Midtown West Junction", eastKm: -0.30, northKm: 2.05, corridor: "Crosstown" },
  { id: "N_CIVIC", label: "Central Civic Hub (Hwy 101)", eastKm: 1.40, northKm: 1.50, corridor: "Hwy 101" },
  { id: "N_EMBARC", label: "East Waterfront Terminal", eastKm: 3.55, northKm: 3.15, corridor: "Waterfront" },
  { id: "N_SOMA", label: "East Bridge Approach", eastKm: 3.65, northKm: 1.85, corridor: "I-80" },
  { id: "N_HAIGHT", label: "Mid-West Arterial", eastKm: -0.85, northKm: 0.60, corridor: "Central" },
  { id: "N_TWINP", label: "High-Ground Ridgeway", eastKm: -1.15, northKm: -1.28, corridor: "Ridgeway" },
  { id: "N_POTRERO", label: "Sector 4 Bridge Approach", eastKm: 3.05, northKm: -0.05, corridor: "Sector 4" },
  { id: "N_MISSIONBAY", label: "East Medical Supply Hub", eastKm: 3.90, northKm: 0.16, corridor: "3rd St" },
  { id: "N_DOGPATCH", label: "Southeast Logistics Depot", eastKm: 4.35, northKm: -0.95, corridor: "3rd St" },
  { id: "N_MISSION", label: "Central Trauma Hospital", eastKm: 2.50, northKm: -1.05, corridor: "Hwy 101" },
  { id: "N_HWY9_W", label: "Highway 9 West", eastKm: 1.18, northKm: -1.95, corridor: "Highway 9" },
  { id: "N_HWY9_E", label: "Highway 9 East", eastKm: 3.45, northKm: -2.00, corridor: "Highway 9" },
  { id: "N_GLEN", label: "South Ridgeway Clinic", eastKm: -0.05, northKm: -3.55, corridor: "Ridgeway" },
  { id: "N_ALEMANY", label: "I-280 South Interchange", eastKm: 1.80, northKm: -3.60, corridor: "I-280" },
  { id: "N_BAYVIEW", label: "Southeast Fuel Terminal", eastKm: 4.00, northKm: -3.85, corridor: "3rd St" },
];

export const ROAD_EDGES: RoadEdge[] = [
  { from: "N_PORT", to: "N_EMBARC", name: "Waterfront North", speedLimitKmh: 50, floodProne: true },
  { from: "N_PORT", to: "N_MARINA", name: "Bayfront Blvd", speedLimitKmh: 50, floodProne: true },
  { from: "N_MARINA", to: "N_PRESIDIO", name: "North Causeway", speedLimitKmh: 55, floodProne: true },
  { from: "N_MARINA", to: "N_GEARY", name: "North-Midtown Corridor", speedLimitKmh: 45 },
  { from: "N_PRESIDIO", to: "N_RICHMOND", name: "Hwy 1 North", speedLimitKmh: 55 },
  { from: "N_RICHMOND", to: "N_GEARY", name: "West Expressway", speedLimitKmh: 50 },
  { from: "N_RICHMOND", to: "N_SUNSET", name: "West Perimeter Way", speedLimitKmh: 45, floodProne: true },
  { from: "N_SUNSET", to: "N_PARKSIDE", name: "Coastal Blvd", speedLimitKmh: 50 },
  { from: "N_SUNSET", to: "N_HAIGHT", name: "West-Central Arterial", speedLimitKmh: 45 },
  { from: "N_PARKSIDE", to: "N_MERCED", name: "Hwy 1 South", speedLimitKmh: 55 },
  { from: "N_PARKSIDE", to: "N_TWINP", name: "Ridgeway West Link", speedLimitKmh: 45 },
  { from: "N_MERCED", to: "N_GLEN", name: "I-280 West Bypass", speedLimitKmh: 65 },
  { from: "N_GEARY", to: "N_CIVIC", name: "Midtown Connector", speedLimitKmh: 45 },
  { from: "N_GEARY", to: "N_HAIGHT", name: "Inner West Arterial", speedLimitKmh: 45 },
  { from: "N_CIVIC", to: "N_EMBARC", name: "Central Artery East", speedLimitKmh: 40 },
  { from: "N_CIVIC", to: "N_SOMA", name: "SoMa Connector", speedLimitKmh: 45 },
  { from: "N_CIVIC", to: "N_POTRERO", name: "Hwy 101 Central", speedLimitKmh: 65 },
  { from: "N_CIVIC", to: "N_HAIGHT", name: "Central Arterial West", speedLimitKmh: 45 },
  { from: "N_EMBARC", to: "N_SOMA", name: "Waterfront South", speedLimitKmh: 45, floodProne: true },
  { from: "N_SOMA", to: "N_MISSIONBAY", name: "East Channel Bridge", speedLimitKmh: 45, bridge: true },
  { from: "N_SOMA", to: "N_POTRERO", name: "I-80 Ramp", speedLimitKmh: 60 },
  { from: "N_HAIGHT", to: "N_TWINP", name: "Ridgeway Climb", speedLimitKmh: 45 },
  { from: "N_HAIGHT", to: "N_MISSION", name: "Central Diagonal", speedLimitKmh: 45 },
  { from: "N_TWINP", to: "N_GLEN", name: "High-Ground Ridgeway", speedLimitKmh: 55 },
  { from: "N_TWINP", to: "N_HWY9_W", name: "Ridgeway / Hwy 9 Link", speedLimitKmh: 50 },
  { from: "N_POTRERO", to: "N_MISSIONBAY", name: "Sector 4 Crossway", speedLimitKmh: 40 },
  { from: "N_POTRERO", to: "N_MISSION", name: "Sector 4 Bridge", speedLimitKmh: 55, bridge: true },
  { from: "N_MISSIONBAY", to: "N_DOGPATCH", name: "3rd St Waterfront", speedLimitKmh: 45, floodProne: true },
  { from: "N_DOGPATCH", to: "N_HWY9_E", name: "Depot / Hwy 9 Link", speedLimitKmh: 50, floodProne: true },
  { from: "N_DOGPATCH", to: "N_BAYVIEW", name: "South Creek Bridge", speedLimitKmh: 50, bridge: true, floodProne: true },
  { from: "N_MISSION", to: "N_HWY9_W", name: "Hwy 101 / Hwy 9 West", speedLimitKmh: 50 },
  { from: "N_MISSION", to: "N_HWY9_E", name: "Sector 4 / Hwy 9 Link", speedLimitKmh: 55 },
  { from: "N_HWY9_W", to: "N_HWY9_E", name: "Highway 9 Express", speedLimitKmh: 65, floodProne: true },
  { from: "N_HWY9_W", to: "N_ALEMANY", name: "Hwy 101 South", speedLimitKmh: 70 },
  { from: "N_HWY9_W", to: "N_GLEN", name: "South Ridgeway Connector", speedLimitKmh: 50 },
  { from: "N_HWY9_E", to: "N_BAYVIEW", name: "3rd St South", speedLimitKmh: 50, floodProne: true },
  { from: "N_HWY9_E", to: "N_ALEMANY", name: "Bayshore / South Bypass", speedLimitKmh: 60 },
  { from: "N_GLEN", to: "N_ALEMANY", name: "I-280 South Bypass", speedLimitKmh: 75 },
  { from: "N_ALEMANY", to: "N_BAYVIEW", name: "South Terminal Connector", speedLimitKmh: 50 },
];

export function buildRoadNodes(centerLat: number, centerLng: number): RoadNode[] {
  return ROAD_NODE_TEMPLATES.map((t) => {
    const pt = offsetLatLng(centerLat, centerLng, t.eastKm, t.northKm);
    return {
      id: t.id,
      label: t.label,
      lat: pt.lat,
      lng: pt.lng,
      corridor: t.corridor,
    };
  });
}

export function getRoadNodeCoord(
  centerLat: number,
  centerLng: number,
  nodeId: string
): RoadNode {
  const nodes = buildRoadNodes(centerLat, centerLng);
  return nodes.find((n) => n.id === nodeId) ?? nodes[0];
}

export function findNearestRoadNode(point: LatLng, nodes: RoadNode[]): RoadNode {
  let best = nodes[0];
  let bestDist = Infinity;
  for (const node of nodes) {
    const d = haversineKm(point, node);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

export function isHazardBlockingForVehicle(
  hazard: HazardZoneDTO,
  vehicleType: string
): boolean {
  if (!hazard.active) return false;
  if (vehicleType === "MEDICAL_DRONE") {
    return hazard.type === "CYCLONE_SURGE" && hazard.severity === "CRITICAL";
  }
  if (vehicleType === "RESCUE_BOAT") {
    return hazard.type === "BRIDGE_COLLAPSE" || hazard.type === "SEISMIC_RUPTURE";
  }
  if (vehicleType === "ALL_TERRAIN_4X4") {
    if (hazard.type === "BRIDGE_COLLAPSE") return true;
    if (hazard.severity === "CRITICAL") return true;
    return hazard.waterDepthM >= 1.0;
  }
  return true;
}

/**
 * Computes an A* shortest safe path from `origin` to `destination` avoiding any hazard
 * polygons that block `vehicleType`. Works around any operational `(centerLat, centerLng)`.
 */
export function computeSafeRoute(
  origin: LatLng,
  destination: LatLng,
  hazards: HazardZoneDTO[],
  vehicleType: string,
  center?: { lat: number; lng: number }
): {
  waypoints: LatLng[];
  distanceKm: number;
  etaMinutes: number;
  usedFallbackDirect: boolean;
} {
  const blockingHazards = hazards.filter((h) =>
    isHazardBlockingForVehicle(h, vehicleType)
  );

  if (vehicleType === "MEDICAL_DRONE") {
    const blocked = blockingHazards.some((h) =>
      segmentIntersectsPolygon(origin, destination, h.polygon)
    );
    const waypoints: LatLng[] = blocked
      ? [
          { lat: origin.lat, lng: origin.lng, label: "Origin" },
          {
            lat: (origin.lat + destination.lat) / 2 + 0.015,
            lng: (origin.lng + destination.lng) / 2 - 0.015,
            label: "Aerial Detour",
          },
          { lat: destination.lat, lng: destination.lng, label: "Destination" },
        ]
      : [
          { lat: origin.lat, lng: origin.lng, label: "Origin" },
          { lat: destination.lat, lng: destination.lng, label: "Destination" },
        ];
    const dist = routeDistanceKm(waypoints);
    return {
      waypoints,
      distanceKm: dist,
      etaMinutes: Math.max(3, Math.round((dist / 78) * 60)),
      usedFallbackDirect: false,
    };
  }

  const cLat = center?.lat ?? (origin.lat + destination.lat) / 2;
  const cLng = center?.lng ?? (origin.lng + destination.lng) / 2;
  const nodes = buildRoadNodes(cLat, cLng);
  const nodeMap = new Map<string, RoadNode>(nodes.map((n) => [n.id, n]));
  const adjacency = new Map<
    string,
    Array<{ to: string; edge: RoadEdge; distKm: number }>
  >();
  for (const n of nodes) adjacency.set(n.id, []);
  for (const edge of ROAD_EDGES) {
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) continue;
    const distKm = haversineKm(a, b);
    adjacency.get(edge.from)?.push({ to: edge.to, edge, distKm });
    adjacency.get(edge.to)?.push({ to: edge.from, edge, distKm });
  }

  const startNode = findNearestRoadNode(origin, nodes);
  const goalNode = findNearestRoadNode(destination, nodes);

  const openSet = new Set<string>([startNode.id]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();

  for (const n of nodes) {
    gScore.set(n.id, Infinity);
    fScore.set(n.id, Infinity);
  }
  gScore.set(startNode.id, 0);
  fScore.set(startNode.id, haversineKm(startNode, goalNode));

  while (openSet.size > 0) {
    let currentId = "";
    let lowestF = Infinity;
    for (const id of Array.from(openSet)) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        currentId = id;
      }
    }

    if (!currentId) break;
    if (currentId === goalNode.id) {
      const pathIds: string[] = [currentId];
      while (cameFrom.has(currentId)) {
        currentId = cameFrom.get(currentId)!;
        pathIds.unshift(currentId);
      }

      const waypoints: LatLng[] = [{ lat: origin.lat, lng: origin.lng, label: "Start" }];
      for (const id of pathIds) {
        const node = nodeMap.get(id)!;
        if (haversineKm(waypoints[waypoints.length - 1], node) > 0.05) {
          waypoints.push({
            lat: node.lat,
            lng: node.lng,
            nodeId: node.id,
            label: node.label,
          });
        }
      }
      if (haversineKm(waypoints[waypoints.length - 1], destination) > 0.05) {
        waypoints.push({
          lat: destination.lat,
          lng: destination.lng,
          label: "Destination",
        });
      }

      const dist = routeDistanceKm(waypoints);
      const avgSpeed =
        vehicleType === "ALL_TERRAIN_4X4"
          ? 48
          : vehicleType === "RESCUE_BOAT"
          ? 36
          : 44;
      return {
        waypoints,
        distanceKm: dist,
        etaMinutes: Math.max(4, Math.round((dist / avgSpeed) * 60)),
        usedFallbackDirect: false,
      };
    }

    openSet.delete(currentId);
    const currentNode = nodeMap.get(currentId)!;
    const neighbors = adjacency.get(currentId) ?? [];

    for (const neighbor of neighbors) {
      const nextNode = nodeMap.get(neighbor.to)!;
      const edgeBlocked = blockingHazards.some((h) =>
        segmentIntersectsPolygon(currentNode, nextNode, h.polygon)
      );
      if (edgeBlocked) continue;

      const penalty =
        neighbor.edge.floodProne && vehicleType === "HEAVY_TRUCK" ? 1.15 : 1.0;
      const tentativeG =
        (gScore.get(currentId) ?? Infinity) + neighbor.distKm * penalty;

      if (tentativeG < (gScore.get(neighbor.to) ?? Infinity)) {
        cameFrom.set(neighbor.to, currentId);
        gScore.set(neighbor.to, tentativeG);
        fScore.set(neighbor.to, tentativeG + haversineKm(nextNode, goalNode));
        openSet.add(neighbor.to);
      }
    }
  }

  const midLat = (origin.lat + destination.lat) / 2;
  const midLng = (origin.lng + destination.lng) / 2;
  const fallback: LatLng[] = [
    { lat: origin.lat, lng: origin.lng, label: "Origin" },
    { lat: midLat + 0.014, lng: midLng - 0.016, label: "Emergency Bypass" },
    { lat: destination.lat, lng: destination.lng, label: "Destination" },
  ];
  const dist = routeDistanceKm(fallback);
  return {
    waypoints: fallback,
    distanceKm: dist,
    etaMinutes: Math.max(8, Math.round((dist / 36) * 60)),
    usedFallbackDirect: true,
  };
}
