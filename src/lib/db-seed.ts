import { prisma } from "./prisma";
import { buildSeedData, LocationAnchor, ScenarioKey, SCENARIOS } from "./seed-data";

let activeSeedPromise: Promise<void> | null = null;

export async function ensureSeeded(
  forceScenario?: ScenarioKey,
  location?: LocationAnchor
): Promise<void> {
  if (!forceScenario && !location) {
    if (activeSeedPromise) {
      await activeSeedPromise;
      return;
    }
    const existing = await prisma.simulationState.findUnique({
      where: { id: "singleton" },
    });
    if (existing) return;
    activeSeedPromise = runSeedInternal(forceScenario, location).finally(() => {
      activeSeedPromise = null;
    });
    await activeSeedPromise;
    return;
  }

  await runSeedInternal(forceScenario, location);
}

async function runSeedInternal(
  forceScenario?: ScenarioKey,
  location?: LocationAnchor
): Promise<void> {

  const scenarioKey: ScenarioKey = forceScenario ?? "coastal-cyclone";
  const data = buildSeedData(scenarioKey, location);
  const geminiEnabled = Boolean(process.env.GEMINI_API_KEY?.trim());

  // Clear existing state in dependency order
  await prisma.agentLog.deleteMany();
  await prisma.dispatchOrder.deleteMany();
  await prisma.telemetrySnapshot.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.hazardZone.deleteMany();
  await prisma.reliefZone.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.simulationState.deleteMany();

  await prisma.simulationState.create({
    data: {
      id: "singleton",
      scenarioKey: data.scenario.key,
      scenarioName: data.scenario.name,
      locationName: data.location.name,
      centerLat: data.location.lat,
      centerLng: data.location.lng,
      isRunning: true,
      speedMultiplier: 1,
      tickCount: 0,
      blockedRoutesAvoided: 3,
      autonomousReroutes: 2,
      deliveriesCompleted: 4,
      avgEtaMinutes: 14.2,
      geminiEnabled,
    },
  });

  const supplierMap = new Map<string, string>();
  for (const s of data.suppliers) {
    const created = await prisma.supplier.create({ data: s });
    supplierMap.set(s.code, created.id);
  }

  const zoneMap = new Map<string, string>();
  for (const z of data.reliefZones) {
    const created = await prisma.reliefZone.create({ data: z });
    zoneMap.set(z.code, created.id);
  }

  for (const h of data.hazards) {
    await prisma.hazardZone.create({
      data: {
        code: h.code,
        name: h.name,
        type: h.type,
        severity: h.severity,
        polygonJson: JSON.stringify(h.polygon),
        centerLat: h.centerLat,
        centerLng: h.centerLng,
        radiusMeters: h.radiusMeters,
        waterDepthM: h.waterDepthM,
        active: true,
        detectedBy: "SENTINEL",
      },
    });
  }

  let orderNum = 101;
  for (const v of data.vehicles) {
    const vehicle = await prisma.vehicle.create({
      data: {
        callsign: v.callsign,
        name: v.name,
        type: v.type,
        status: v.status,
        lat: v.lat,
        lng: v.lng,
        fuelPct: v.fuelPct,
        speedKmh: v.speedKmh,
        capacityUnits: v.capacityUnits,
        driverName: v.driverName,
        cargoSummary: v.cargoSummary,
        routeJson: JSON.stringify(v.route),
        originalRouteJson: JSON.stringify(v.originalRoute),
        waypointIndex: v.waypointIndex,
        segmentProgress: v.segmentProgress,
        etaMinutes: v.etaMinutes,
        rerouteCount: v.rerouteCount,
        rerouteHistoryJson: JSON.stringify(
          v.rerouteCount > 0
            ? [
                {
                  timestamp: new Date().toISOString(),
                  reason: "Initial hazard avoidance around coastal inundation",
                  hazardName: data.hazards[0].name,
                  etaDeltaMin: 6,
                  oldWaypointsCount: 5,
                  newWaypointsCount: v.route.length,
                },
              ]
            : []
        ),
      },
    });

    if (v.status === "EN_ROUTE" && v.supplierCode && v.zoneCode) {
      const supplierId = supplierMap.get(v.supplierCode);
      const reliefZoneId = zoneMap.get(v.zoneCode);
      if (supplierId && reliefZoneId) {
        const order = await prisma.dispatchOrder.create({
          data: {
            orderCode: `DSP-${orderNum++}`,
            supplierId,
            reliefZoneId,
            vehicleId: vehicle.id,
            resourceType: v.resourceType ?? "WATER",
            quantity: v.quantity ?? 500,
            priorityScore: 84,
            status: "IN_TRANSIT",
            hitlRequired: false,
          },
        });
        await prisma.vehicle.update({
          where: { id: vehicle.id },
          data: { activeOrderId: order.id },
        });
      }
    }
  }

  for (const log of data.initialLogs) {
    await prisma.agentLog.create({
      data: {
        fromAgent: log.fromAgent,
        toAgent: log.toAgent,
        eventType: log.eventType,
        severity: log.severity,
        message: log.message,
        reasoning: log.reasoning,
        aiPowered: false,
      },
    });
  }

  // Seed baseline telemetry points for rich initial Analytics chart
  const baselinePoints = [
    { tick: -5, unmetDemand: 18400, fulfilledUnits: 2100, activeFleet: 3, avgEta: 21.4, reroutesSaved: 0 },
    { tick: -4, unmetDemand: 17600, fulfilledUnits: 2900, activeFleet: 4, avgEta: 19.8, reroutesSaved: 1 },
    { tick: -3, unmetDemand: 16800, fulfilledUnits: 3700, activeFleet: 4, avgEta: 17.5, reroutesSaved: 1 },
    { tick: -2, unmetDemand: 15900, fulfilledUnits: 4600, activeFleet: 5, avgEta: 16.1, reroutesSaved: 2 },
    { tick: -1, unmetDemand: 15100, fulfilledUnits: 5400, activeFleet: 5, avgEta: 15.0, reroutesSaved: 2 },
    { tick: 0, unmetDemand: 14550, fulfilledUnits: 6155, activeFleet: 5, avgEta: 14.2, reroutesSaved: 2 },
  ];
  for (const pt of baselinePoints) {
    await prisma.telemetrySnapshot.create({ data: pt });
  }
}

export function getAvailableScenarios() {
  return Object.values(SCENARIOS);
}
