import dns from "node:dns";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { haversineKm, routeDistanceKm, routeIntersectsPolygon } from "./geo";
import { prisma } from "./prisma";
import { computeSafeRoute } from "./routing";
import {
  AgentName,
  HazardZoneDTO,
  LatLng,
  RerouteHistoryEntry,
  ResourceType,
  TargetAgentName,
} from "./types";

let geminiClient: GoogleGenerativeAI | null | undefined;

function getGeminiClient(): GoogleGenerativeAI | null {
  if (geminiClient !== undefined) return geminiClient;
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    geminiClient = null;
    return null;
  }
  geminiClient = new GoogleGenerativeAI(key);
  return geminiClient;
}

export async function generateAgentReasoning(
  agent: AgentName,
  contextPrompt: string,
  fallbackMessage: string,
  fallbackReasoning: string
): Promise<{ message: string; reasoning: string; aiPowered: boolean }> {
  const client = getGeminiClient();
  if (!client) {
    return {
      message: fallbackMessage,
      reasoning: fallbackReasoning,
      aiPowered: false,
    };
  }

  try {
    try {
      dns.setDefaultResultOrder("ipv4first");
    } catch {
      // Ignore if unsupported
    }
    const model = client.getGenerativeModel({ model: "gemini-3.5-flash-lite" });
    const prompt = `You are the ${agent} Agent inside AEGIS-FLOW, an autonomous emergency relief supply chain command system.
Return ONLY valid JSON with keys "message" (1 crisp tactical sentence under 160 chars) and "reasoning" (1 short sentence under 160 chars).
Context: ${contextPrompt}`;

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Gemini timeout")), 4500)
    );
    const result = await Promise.race([
      model.generateContent(prompt),
      timeoutPromise,
    ]);
    const text = result.response.text().trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.message && parsed.reasoning) {
        return {
          message: String(parsed.message).slice(0, 220),
          reasoning: String(parsed.reasoning).slice(0, 220),
          aiPowered: true,
        };
      }
    }
  } catch {
    // Seamless deterministic fallback
  }

  return {
    message: fallbackMessage,
    reasoning: fallbackReasoning,
    aiPowered: false,
  };
}

export async function logAgentEvent(params: {
  fromAgent: AgentName;
  toAgent: TargetAgentName;
  eventType: string;
  severity: "INFO" | "WARN" | "CRITICAL" | "SUCCESS";
  message: string;
  reasoning?: string;
  aiPowered?: boolean;
  metadata?: Record<string, unknown>;
}) {
  return prisma.agentLog.create({
    data: {
      fromAgent: params.fromAgent,
      toAgent: params.toAgent,
      eventType: params.eventType,
      severity: params.severity,
      message: params.message,
      reasoning: params.reasoning ?? null,
      aiPowered: params.aiPowered ?? false,
      metadataJson: JSON.stringify(params.metadata ?? {}),
    },
  });
}

function parseHazards(
  rows: Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    severity: string;
    polygonJson: string;
    centerLat: number;
    centerLng: number;
    radiusMeters: number;
    waterDepthM: number;
    active: boolean;
    detectedBy: string;
    createdAt: Date;
  }>
): HazardZoneDTO[] {
  return rows.map((h) => ({
    id: h.id,
    code: h.code,
    name: h.name,
    type: h.type,
    severity: h.severity,
    polygon: JSON.parse(h.polygonJson) as LatLng[],
    centerLat: h.centerLat,
    centerLng: h.centerLng,
    radiusMeters: h.radiusMeters,
    waterDepthM: h.waterDepthM,
    active: h.active,
    detectedBy: h.detectedBy,
    createdAt: h.createdAt.toISOString(),
  }));
}

/**
 * Pathfinder Agent: scans all EN_ROUTE / REROUTING vehicles against active HazardZones.
 * Whenever a route intersects an active hazard, calculates an A* safe detour,
 * preserves originalRouteJson for map comparison, and logs inter-agent comms.
 */
export async function runPathfinderHazardSweep(triggerHazardName?: string): Promise<number> {
  const [sim, hazardRows, activeVehicles] = await Promise.all([
    prisma.simulationState.findUnique({ where: { id: "singleton" } }),
    prisma.hazardZone.findMany({ where: { active: true } }),
    prisma.vehicle.findMany({
      where: { status: { in: ["EN_ROUTE", "REROUTING"] } },
    }),
  ]);
  const center = sim ? { lat: sim.centerLat, lng: sim.centerLng } : undefined;

  const hazards = parseHazards(hazardRows);
  let reroutedCount = 0;

  for (const vehicle of activeVehicles) {
    const route = JSON.parse(vehicle.routeJson || "[]") as LatLng[];
    if (route.length < 2) continue;

    // Determine which active hazard intersects this vehicle's remaining path
    const intersectingHazard = hazards.find((h) => {
      if (vehicle.type === "MEDICAL_DRONE" && h.type !== "CYCLONE_SURGE") return false;
      if (
        vehicle.type === "RESCUE_BOAT" &&
        h.type !== "BRIDGE_COLLAPSE" &&
        h.type !== "SEISMIC_RUPTURE"
      ) {
        return false;
      }
      if (
        vehicle.type === "ALL_TERRAIN_4X4" &&
        h.severity !== "CRITICAL" &&
        h.type !== "BRIDGE_COLLAPSE" &&
        h.waterDepthM < 1.0
      ) {
        return false;
      }
      // Check from current vehicle position through remaining waypoints
      const remainingPath: LatLng[] = [
        { lat: vehicle.lat, lng: vehicle.lng },
        ...route.slice(Math.min(vehicle.waypointIndex + 1, route.length - 1)),
      ];
      return routeIntersectsPolygon(remainingPath, h.polygon, 0);
    });

    if (!intersectingHazard) continue;

    const destination = route[route.length - 1];
    const currentPos: LatLng = { lat: vehicle.lat, lng: vehicle.lng };
    const safePlan = computeSafeRoute(
      currentPos,
      destination,
      hazards,
      vehicle.type,
      center
    );

    const oldRemainingDist = routeDistanceKm([
      currentPos,
      ...route.slice(Math.min(vehicle.waypointIndex + 1, route.length - 1)),
    ]);
    const oldEta = Math.max(
      3,
      Math.round((oldRemainingDist / Math.max(25, vehicle.speedKmh)) * 60)
    );
    const etaDeltaMin = Math.max(2, safePlan.etaMinutes - oldEta);

    // Keep originalRoute untouched if already preserved, or snapshot remaining + traversed
    const existingOriginal = JSON.parse(vehicle.originalRouteJson || "[]") as LatLng[];
    const originalRoute = existingOriginal.length >= 2 ? existingOriginal : route;

    const history = JSON.parse(
      vehicle.rerouteHistoryJson || "[]"
    ) as RerouteHistoryEntry[];
    history.unshift({
      timestamp: new Date().toISOString(),
      reason: `Avoided ${intersectingHazard.name} (${intersectingHazard.severity})`,
      hazardName: intersectingHazard.name,
      etaDeltaMin,
      oldWaypointsCount: route.length,
      newWaypointsCount: safePlan.waypoints.length,
    });

    await prisma.vehicle.update({
      where: { id: vehicle.id },
      data: {
        status: "REROUTING",
        routeJson: JSON.stringify(safePlan.waypoints),
        originalRouteJson: JSON.stringify(originalRoute),
        waypointIndex: 0,
        segmentProgress: 0,
        etaMinutes: safePlan.etaMinutes,
        rerouteCount: vehicle.rerouteCount + 1,
        rerouteHistoryJson: JSON.stringify(history.slice(0, 10)),
      },
    });

    if (vehicle.activeOrderId) {
      await prisma.dispatchOrder.updateMany({
        where: { id: vehicle.activeOrderId },
        data: { status: "REROUTED" },
      });
    }

    const aiMsg = await generateAgentReasoning(
      "PATHFINDER",
      `Vehicle ${vehicle.callsign} (${vehicle.name}) route intersected ${intersectingHazard.name} (${intersectingHazard.type}, depth ${intersectingHazard.waterDepthM}m). Computed safe A* detour (+${etaDeltaMin} min, new ETA ${safePlan.etaMinutes} min).`,
      `Recalculated safe detour for ${vehicle.name} (${vehicle.callsign}) around ${intersectingHazard.name} (+${etaDeltaMin} mins). Safe corridor locked.`,
      `Polygon intersection detected ahead of waypoint ${vehicle.waypointIndex + 1}; A* bypass reduced hazard exposure to 0%.`
    );

    await logAgentEvent({
      fromAgent: "PATHFINDER",
      toAgent: "FLEET",
      eventType: "REROUTE_REQUIRED",
      severity: "WARN",
      message: aiMsg.message,
      reasoning: aiMsg.reasoning,
      aiPowered: aiMsg.aiPowered,
      metadata: {
        vehicleCallsign: vehicle.callsign,
        hazardName: triggerHazardName ?? intersectingHazard.name,
        etaDeltaMin,
      },
    });

    await logAgentEvent({
      fromAgent: "FLEET",
      toAgent: "COMMANDER",
      eventType: "ROUTE_LOCKED",
      severity: "SUCCESS",
      message: `${vehicle.callsign} acknowledged detour waypoints. Telemetry locked; new ETA ${safePlan.etaMinutes}m.`,
      reasoning: `Driver ${vehicle.driverName} confirmed bypass corridor clearance with ${Math.round(vehicle.fuelPct)}% fuel reserve.`,
    });

    reroutedCount++;
  }

  if (reroutedCount > 0) {
    await prisma.simulationState.update({
      where: { id: "singleton" },
      data: {
        autonomousReroutes: { increment: reroutedCount },
        blockedRoutesAvoided: { increment: reroutedCount },
      },
    });
  }

  return reroutedCount;
}

/**
 * Autonomous Scout -> Fleet -> Commander dispatch cycle.
 * Matches highest-urgency unmet zone deficits to idle vehicles and operational suppliers.
 */
export async function runAutonomousDispatchCycle(): Promise<void> {
  const [sim, zones, suppliers, idleVehicles, hazardsRaw, pendingHitlCount] =
    await Promise.all([
      prisma.simulationState.findUnique({ where: { id: "singleton" } }),
      prisma.reliefZone.findMany(),
      prisma.supplier.findMany({ where: { status: { not: "OFFLINE" } } }),
      prisma.vehicle.findMany({ where: { status: "IDLE" } }),
      prisma.hazardZone.findMany({ where: { active: true } }),
      prisma.dispatchOrder.count({ where: { status: "PENDING_HITL" } }),
    ]);
  const center = sim ? { lat: sim.centerLat, lng: sim.centerLng } : undefined;

  if (idleVehicles.length === 0 || suppliers.length === 0 || zones.length === 0) {
    return;
  }

  const hazards = parseHazards(hazardsRaw);

  // Compute remaining deficits per zone
  const scoredZones = zones
    .map((z) => {
      const rawDeficits: Array<{ type: ResourceType; amount: number }> = [
        { type: "MEDICAL", amount: Math.max(0, z.medicalNeed - z.medicalDelivered) },
        { type: "WATER", amount: Math.max(0, z.waterNeed - z.waterDelivered) },
        { type: "FOOD", amount: Math.max(0, z.foodNeed - z.foodDelivered) },
        { type: "SHELTER", amount: Math.max(0, z.shelterNeed - z.shelterDelivered) },
        { type: "FUEL", amount: Math.max(0, z.fuelNeed - z.fuelDelivered) },
      ];
      const deficits = rawDeficits.sort((a, b) => {
        // Weight medical & water higher
        const wA = a.type === "MEDICAL" ? a.amount * 8 : a.amount;
        const wB = b.type === "MEDICAL" ? b.amount * 8 : b.amount;
        return wB - wA;
      });

      const topDeficit = deficits[0];
      const urgencyWeight =
        z.urgency === "CRITICAL"
          ? 3.0
          : z.urgency === "HIGH"
          ? 2.0
          : z.urgency === "MODERATE"
          ? 1.3
          : 0.8;
      const priorityScore =
        topDeficit.amount > 0
          ? (urgencyWeight * z.vulnerableCount) / Math.max(15, z.timeToDepletionMin)
          : 0;

      return { zone: z, topDeficit, priorityScore };
    })
    .filter((entry) => entry.topDeficit.amount > 15)
    .sort((a, b) => b.priorityScore - a.priorityScore);

  if (scoredZones.length === 0) return;

  // Check if there is already an active order for the top zone + resource
  const activeOrders = await prisma.dispatchOrder.findMany({
    where: { status: { in: ["IN_TRANSIT", "REROUTED", "APPROVED", "PENDING_HITL"] } },
  });

  const target = scoredZones.find(
    (sz) =>
      !activeOrders.some(
        (o) =>
          o.reliefZoneId === sz.zone.id &&
          o.resourceType === sz.topDeficit.type
      )
  );
  if (!target) return;

  const { zone, topDeficit, priorityScore } = target;
  const stockField =
    topDeficit.type === "WATER"
      ? "waterStock"
      : topDeficit.type === "MEDICAL"
      ? "medicalStock"
      : topDeficit.type === "FOOD"
      ? "foodStock"
      : topDeficit.type === "SHELTER"
      ? "shelterStock"
      : "fuelStock";

  // Scout picks closest supplier with sufficient stock
  const bestSupplier = suppliers
    .filter((s) => s[stockField] >= 25)
    .sort((a, b) => {
      const scoreA = haversineKm(a, zone) + a.leadTimeMin * 0.25;
      const scoreB = haversineKm(b, zone) + b.leadTimeMin * 0.25;
      return scoreA - scoreB;
    })[0];

  if (!bestSupplier) return;

  // Fleet chooses best idle vehicle for terrain & cargo
  const nearFlood = hazards.some(
    (h) =>
      (h.type === "FLASH_FLOOD" || h.type === "CYCLONE_SURGE") &&
      (haversineKm({ lat: h.centerLat, lng: h.centerLng }, zone) < 2.2 ||
        haversineKm({ lat: h.centerLat, lng: h.centerLng }, bestSupplier) < 2.2)
  );

  const chosenVehicle = [...idleVehicles].sort((a, b) => {
    const typeScore = (vType: string) => {
      if (topDeficit.type === "MEDICAL" && vType === "MEDICAL_DRONE") return 100;
      if (nearFlood && (vType === "RESCUE_BOAT" || vType === "ALL_TERRAIN_4X4")) return 90;
      if (topDeficit.type !== "MEDICAL" && vType === "HEAVY_TRUCK") return 80;
      return 50;
    };
    return (
      typeScore(b.type) -
      haversineKm(b, bestSupplier) * 5 -
      (typeScore(a.type) - haversineKm(a, bestSupplier) * 5)
    );
  })[0];

  if (!chosenVehicle) return;

  const dispatchQty = Math.min(
    topDeficit.amount,
    bestSupplier[stockField],
    chosenVehicle.type === "MEDICAL_DRONE"
      ? 65
      : Math.max(60, Math.round(chosenVehicle.capacityUnits * 0.8))
  );
  if (dispatchQty <= 0) return;

  const safeRoute = computeSafeRoute(
    { lat: bestSupplier.lat, lng: bestSupplier.lng },
    { lat: zone.lat, lng: zone.lng },
    hazards,
    chosenVehicle.type,
    center
  );

  // Check if critical medical contention warrants HITL escalation (keep max 1-2 open HITL cards)
  const criticalZonesCount = scoredZones.filter(
    (sz) => sz.zone.urgency === "CRITICAL"
  ).length;
  const shouldEscalateHitl =
    pendingHitlCount === 0 &&
    topDeficit.type === "MEDICAL" &&
    criticalZonesCount >= 2 &&
    bestSupplier.medicalStock < 260;

  const orderCode = `DSP-${Math.floor(200 + Math.random() * 799)}`;

  if (shouldEscalateHitl) {
    await prisma.dispatchOrder.create({
      data: {
        orderCode,
        supplierId: bestSupplier.id,
        reliefZoneId: zone.id,
        vehicleId: chosenVehicle.id,
        resourceType: topDeficit.type,
        quantity: dispatchQty,
        priorityScore: Number(priorityScore.toFixed(1)),
        status: "PENDING_HITL",
        hitlRequired: true,
        hitlReason: `Scarce ${topDeficit.type} contention between ${zone.name} (TTD ${zone.timeToDepletionMin}m) and secondary critical zone.`,
      },
    });

    await logAgentEvent({
      fromAgent: "COMMANDER",
      toAgent: "OPERATOR",
      eventType: "HITL_ESCALATION",
      severity: "CRITICAL",
      message: `HITL Approval Requested [${orderCode}]: Allocate ${dispatchQty} ${topDeficit.type} from ${bestSupplier.code} to ${zone.name} via ${chosenVehicle.callsign}?`,
      reasoning: `Multiple CRITICAL zones competing for finite medical inventory; operator confirmation requested before locking manifest.`,
      metadata: { orderCode, zoneCode: zone.code },
    });
    return;
  }

  // Autonomous approval & launch
  const order = await prisma.dispatchOrder.create({
    data: {
      orderCode,
      supplierId: bestSupplier.id,
      reliefZoneId: zone.id,
      vehicleId: chosenVehicle.id,
      resourceType: topDeficit.type,
      quantity: dispatchQty,
      priorityScore: Number(priorityScore.toFixed(1)),
      status: "IN_TRANSIT",
      hitlRequired: false,
    },
  });

  await prisma.supplier.update({
    where: { id: bestSupplier.id },
    data: { [stockField]: { decrement: dispatchQty } },
  });

  await prisma.vehicle.update({
    where: { id: chosenVehicle.id },
    data: {
      status: "EN_ROUTE",
      lat: bestSupplier.lat,
      lng: bestSupplier.lng,
      activeOrderId: order.id,
      cargoSummary: `${dispatchQty} ${topDeficit.type} -> ${zone.code}`,
      routeJson: JSON.stringify(safeRoute.waypoints),
      originalRouteJson: JSON.stringify(safeRoute.waypoints),
      waypointIndex: 0,
      segmentProgress: 0,
      etaMinutes: safeRoute.etaMinutes,
    },
  });

  await logAgentEvent({
    fromAgent: "SCOUT",
    toAgent: "FLEET",
    eventType: "DEFICIT_MATCH",
    severity: "INFO",
    message: `Matched ${zone.name} (${dispatchQty} ${topDeficit.type} deficit) to ${bestSupplier.name} (lead ${bestSupplier.leadTimeMin}m).`,
    reasoning: `Priority score ${priorityScore.toFixed(1)} based on ${zone.vulnerableCount} vulnerable civilians & ${zone.timeToDepletionMin}m depletion window.`,
  });

  await logAgentEvent({
    fromAgent: "COMMANDER",
    toAgent: "NETWORK",
    eventType: "DISPATCH_APPROVED",
    severity: "SUCCESS",
    message: `Autonomous Dispatch ${orderCode}: ${chosenVehicle.callsign} (${chosenVehicle.type}) departing ${bestSupplier.code} -> ${zone.code} (ETA ${safeRoute.etaMinutes}m).`,
    reasoning: `Pathfinder confirmed ${safeRoute.waypoints.length}-waypoint hazard-free corridor.`,
  });
}
