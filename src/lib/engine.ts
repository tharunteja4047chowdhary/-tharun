import {
  generateAgentReasoning,
  logAgentEvent,
  runAutonomousDispatchCycle,
  runPathfinderHazardSweep,
} from "./agents";
import { ensureSeeded } from "./db-seed";
import { createHazardPolygon, haversineKm, lerpLatLng, offsetLatLng, routeDistanceKm } from "./geo";
import { prisma } from "./prisma";
import { computeSafeRoute, getRoadNodeCoord } from "./routing";
import { LocationAnchor, ScenarioKey, SCENARIOS } from "./seed-data";
import {
  CommandCenterSnapshot,
  HazardZoneDTO,
  LatLng,
  RerouteHistoryEntry,
  ResourceType,
} from "./types";

type Subscriber = (snapshot: CommandCenterSnapshot) => void;

interface EngineGlobal {
  subscribers: Set<Subscriber>;
  timer: NodeJS.Timeout | null;
  mutex: Promise<void>;
  started: boolean;
  tickInProgress: boolean;
}

const g = globalThis as unknown as { __aegisEngine?: EngineGlobal };

function getEngineState(): EngineGlobal {
  if (!g.__aegisEngine) {
    g.__aegisEngine = {
      subscribers: new Set<Subscriber>(),
      timer: null,
      mutex: Promise.resolve(),
      started: false,
      tickInProgress: false,
    };
  }
  return g.__aegisEngine;
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const state = getEngineState();
  const next = state.mutex.then(fn, fn);
  state.mutex = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function getCommandCenterSnapshot(): Promise<CommandCenterSnapshot> {
  await ensureSeeded();

  const [
    sim,
    suppliers,
    reliefZones,
    vehiclesRaw,
    hazardsRaw,
    dispatchesRaw,
    logsRaw,
    telemetryRaw,
  ] = await Promise.all([
    prisma.simulationState.findUniqueOrThrow({ where: { id: "singleton" } }),
    prisma.supplier.findMany({ orderBy: { code: "asc" } }),
    prisma.reliefZone.findMany({ orderBy: { code: "asc" } }),
    prisma.vehicle.findMany({ orderBy: { callsign: "asc" } }),
    prisma.hazardZone.findMany({
      where: { active: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.dispatchOrder.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        supplier: { select: { name: true, code: true } },
        reliefZone: { select: { name: true, code: true } },
        vehicle: { select: { callsign: true } },
      },
    }),
    prisma.agentLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    prisma.telemetrySnapshot.findMany({
      orderBy: { tick: "desc" },
      take: 30,
    }),
  ]);

  const vehicles = vehiclesRaw.map((v) => ({
    id: v.id,
    callsign: v.callsign,
    name: v.name,
    type: v.type,
    status: v.status,
    lat: v.lat,
    lng: v.lng,
    fuelPct: Number(v.fuelPct.toFixed(1)),
    speedKmh: v.speedKmh,
    capacityUnits: v.capacityUnits,
    driverName: v.driverName,
    activeOrderId: v.activeOrderId,
    cargoSummary: v.cargoSummary,
    route: JSON.parse(v.routeJson || "[]") as LatLng[],
    originalRoute: JSON.parse(v.originalRouteJson || "[]") as LatLng[],
    waypointIndex: v.waypointIndex,
    segmentProgress: v.segmentProgress,
    etaMinutes: Number(v.etaMinutes.toFixed(1)),
    rerouteCount: v.rerouteCount,
    rerouteHistory: JSON.parse(v.rerouteHistoryJson || "[]") as RerouteHistoryEntry[],
  }));

  const hazards: HazardZoneDTO[] = hazardsRaw.map((h) => ({
    id: h.id,
    code: h.code,
    name: h.name,
    type: h.type,
    severity: h.severity,
    polygon: JSON.parse(h.polygonJson || "[]") as LatLng[],
    centerLat: h.centerLat,
    centerLng: h.centerLng,
    radiusMeters: h.radiusMeters,
    waterDepthM: h.waterDepthM,
    active: h.active,
    detectedBy: h.detectedBy,
    createdAt: h.createdAt.toISOString(),
  }));

  const dispatches = dispatchesRaw.map((d) => ({
    id: d.id,
    orderCode: d.orderCode,
    supplierId: d.supplierId,
    reliefZoneId: d.reliefZoneId,
    vehicleId: d.vehicleId,
    resourceType: d.resourceType,
    quantity: d.quantity,
    priorityScore: d.priorityScore,
    status: d.status,
    hitlRequired: d.hitlRequired,
    hitlReason: d.hitlReason,
    hitlDecision: d.hitlDecision,
    createdAt: d.createdAt.toISOString(),
    deliveredAt: d.deliveredAt ? d.deliveredAt.toISOString() : null,
    supplierName: `${d.supplier.code} · ${d.supplier.name}`,
    reliefZoneName: `${d.reliefZone.code} · ${d.reliefZone.name}`,
    vehicleCallsign: d.vehicle?.callsign ?? "Unassigned",
  }));

  const logs = logsRaw.map((l) => ({
    ...l,
    createdAt: l.createdAt.toISOString(),
  }));

  const telemetry = [...telemetryRaw].reverse().map((t) => ({
    ...t,
    createdAt: t.createdAt.toISOString(),
  }));

  let totalNeed = 0;
  let totalDelivered = 0;
  let unmetCriticalDemand = 0;
  let activeReliefZones = 0;
  let criticalZones = 0;

  for (const z of reliefZones) {
    const zNeed = z.waterNeed + z.medicalNeed + z.foodNeed + z.shelterNeed + z.fuelNeed;
    const zDel =
      z.waterDelivered +
      z.medicalDelivered +
      z.foodDelivered +
      z.shelterDelivered +
      z.fuelDelivered;
    const zUnmet =
      Math.max(0, z.waterNeed - z.waterDelivered) +
      Math.max(0, z.medicalNeed - z.medicalDelivered) +
      Math.max(0, z.foodNeed - z.foodDelivered) +
      Math.max(0, z.shelterNeed - z.shelterDelivered) +
      Math.max(0, z.fuelNeed - z.fuelDelivered);

    totalNeed += zNeed;
    totalDelivered += Math.min(zNeed, zDel);
    if (zUnmet > 0) activeReliefZones++;
    if (z.urgency === "CRITICAL") {
      criticalZones++;
      unmetCriticalDemand += zUnmet;
    }
  }

  const activeFleet = vehicles.filter(
    (v) => v.status === "EN_ROUTE" || v.status === "REROUTING"
  );
  const avgEta =
    activeFleet.length > 0
      ? activeFleet.reduce((acc, v) => acc + v.etaMinutes, 0) / activeFleet.length
      : sim.avgEtaMinutes;

  return {
    simulation: {
      ...sim,
      geminiEnabled: Boolean(process.env.GEMINI_API_KEY?.trim()),
      avgEtaMinutes: Number(avgEta.toFixed(1)),
      updatedAt: sim.updatedAt.toISOString(),
    },
    suppliers,
    reliefZones,
    vehicles,
    hazards,
    dispatches,
    logs,
    telemetry,
    kpis: {
      activeReliefZones,
      criticalZones,
      unmetCriticalDemand,
      activeFleetInTransit: activeFleet.length,
      blockedRoutesAvoided: sim.blockedRoutesAvoided,
      avgDeliveryEta: Number(avgEta.toFixed(1)),
      fulfillmentRatePct:
        totalNeed > 0 ? Math.min(100, Math.round((totalDelivered / totalNeed) * 100)) : 100,
    },
  };
}

export async function broadcastSnapshot(): Promise<CommandCenterSnapshot> {
  const snapshot = await getCommandCenterSnapshot();
  const state = getEngineState();
  for (const sub of Array.from(state.subscribers)) {
    try {
      sub(snapshot);
    } catch {
      state.subscribers.delete(sub);
    }
  }
  return snapshot;
}

async function advanceVehiclesOneTick(): Promise<void> {
  const vehicles = await prisma.vehicle.findMany({
    where: { status: { in: ["EN_ROUTE", "REROUTING", "DELIVERED"] } },
  });

  for (const v of vehicles) {
    if (v.status === "DELIVERED") {
      // Transition delivered vehicle back to IDLE standby after 1 pulse
      await prisma.vehicle.update({
        where: { id: v.id },
        data: {
          status: "IDLE",
          activeOrderId: null,
          cargoSummary: "Standby — Ready for Dispatch",
          routeJson: "[]",
          originalRouteJson: "[]",
          waypointIndex: 0,
          segmentProgress: 0,
          etaMinutes: 0,
          fuelPct: Math.min(100, v.fuelPct + 12),
        },
      });
      continue;
    }

    const route = JSON.parse(v.routeJson || "[]") as LatLng[];
    if (route.length < 2) {
      await prisma.vehicle.update({
        where: { id: v.id },
        data: { status: "IDLE" },
      });
      continue;
    }

    let wpIdx = Math.min(v.waypointIndex, route.length - 2);
    let progress = v.segmentProgress;

    const a = route[wpIdx];
    const b = route[wpIdx + 1];
    const segKm = Math.max(0.08, haversineKm(a, b));
    const stepKm = (v.speedKmh / 60) * 0.42;
    progress += stepKm / segKm;

    while (progress >= 1 && wpIdx < route.length - 2) {
      progress -= 1;
      wpIdx++;
    }

    const reachedEnd = wpIdx >= route.length - 2 && progress >= 1;
    const currA = route[wpIdx];
    const currB = route[Math.min(wpIdx + 1, route.length - 1)];
    const newPos = reachedEnd ? currB : lerpLatLng(currA, currB, progress);

    const remainingPath = [newPos, ...route.slice(wpIdx + 1)];
    const remKm = routeDistanceKm(remainingPath);
    const newEta = reachedEnd
      ? 0
      : Math.max(1, Number(((remKm / Math.max(25, v.speedKmh)) * 60).toFixed(1)));

    if (reachedEnd) {
      await prisma.vehicle.update({
        where: { id: v.id },
        data: {
          status: "DELIVERED",
          lat: currB.lat,
          lng: currB.lng,
          waypointIndex: route.length - 1,
          segmentProgress: 1,
          etaMinutes: 0,
          fuelPct: Math.max(15, v.fuelPct - 0.3),
        },
      });

      if (v.activeOrderId) {
        const order = await prisma.dispatchOrder.findUnique({
          where: { id: v.activeOrderId },
          include: { reliefZone: true },
        });

        if (order) {
          await prisma.dispatchOrder.update({
            where: { id: order.id },
            data: { status: "DELIVERED", deliveredAt: new Date() },
          });

          const field =
            order.resourceType === "WATER"
              ? "waterDelivered"
              : order.resourceType === "MEDICAL"
              ? "medicalDelivered"
              : order.resourceType === "FOOD"
              ? "foodDelivered"
              : order.resourceType === "SHELTER"
              ? "shelterDelivered"
              : "fuelDelivered";

          const updatedZone = await prisma.reliefZone.update({
            where: { id: order.reliefZoneId },
            data: {
              [field]: { increment: order.quantity },
              timeToDepletionMin: { increment: 35 },
            },
          });

          // Re-evaluate zone urgency after delivery
          const remRatio =
            (Math.max(0, updatedZone.waterNeed - updatedZone.waterDelivered) +
              Math.max(0, updatedZone.medicalNeed - updatedZone.medicalDelivered) * 8) /
            Math.max(1, updatedZone.waterNeed + updatedZone.medicalNeed * 8);
          const nextUrgency =
            remRatio < 0.2 ? "LOW" : remRatio < 0.45 ? "MODERATE" : remRatio < 0.7 ? "HIGH" : "CRITICAL";

          await prisma.reliefZone.update({
            where: { id: updatedZone.id },
            data: { urgency: nextUrgency },
          });

          await prisma.simulationState.update({
            where: { id: "singleton" },
            data: { deliveriesCompleted: { increment: 1 } },
          });

          await logAgentEvent({
            fromAgent: "FLEET",
            toAgent: "COMMANDER",
            eventType: "DELIVERY_COMPLETE",
            severity: "SUCCESS",
            message: `${v.callsign} completed delivery [${order.orderCode}]: ${order.quantity} ${order.resourceType} unloaded at ${order.reliefZone.name}.`,
            reasoning: `Zone ${order.reliefZone.code} depletion window extended (+35m); urgency recalibrated to ${nextUrgency}.`,
          });
        }
      }
    } else {
      await prisma.vehicle.update({
        where: { id: v.id },
        data: {
          lat: newPos.lat,
          lng: newPos.lng,
          waypointIndex: wpIdx,
          segmentProgress: Number(progress.toFixed(3)),
          etaMinutes: newEta,
          fuelPct: Math.max(12, Number((v.fuelPct - 0.18).toFixed(1))),
          status: v.status === "REROUTING" && wpIdx > 0 ? "EN_ROUTE" : v.status,
        },
      });
    }
  }
}

export async function stepSimulation(force = false): Promise<CommandCenterSnapshot> {
  return enqueue(async () => {
    await ensureSeeded();
    const sim = await prisma.simulationState.findUniqueOrThrow({
      where: { id: "singleton" },
    });

    if (!sim.isRunning && !force) {
      return getCommandCenterSnapshot();
    }

    await advanceVehiclesOneTick();

    const nextTick = sim.tickCount + 1;
    await prisma.simulationState.update({
      where: { id: "singleton" },
      data: { tickCount: nextTick },
    });

    // Periodically run Sentinel + Scout + Fleet + Commander autonomous dispatch
    if (nextTick % 3 === 0) {
      await runPathfinderHazardSweep();
      await runAutonomousDispatchCycle();
    }

    // Keep continuous crisis simulation alive when shelters near 100% fulfillment
    if (nextTick % 6 === 0) {
      const [activeCount, zones] = await Promise.all([
        prisma.vehicle.count({ where: { status: { in: ["EN_ROUTE", "REROUTING"] } } }),
        prisma.reliefZone.findMany(),
      ]);
      const lowDeficitZones = zones.filter(
        (z) =>
          Math.max(0, z.waterNeed - z.waterDelivered) +
            Math.max(0, z.medicalNeed - z.medicalDelivered) <
          150
      );
      if (activeCount < 2 && lowDeficitZones.length >= 4) {
        const pickA = zones[nextTick % zones.length];
        const pickB = zones[(nextTick + 3) % zones.length];
        await prisma.reliefZone.update({
          where: { id: pickA.id },
          data: {
            waterNeed: { increment: 900 },
            medicalNeed: { increment: 65 },
            foodNeed: { increment: 650 },
            urgency: "CRITICAL",
            timeToDepletionMin: 34,
          },
        });
        await prisma.reliefZone.update({
          where: { id: pickB.id },
          data: {
            waterNeed: { increment: 750 },
            shelterNeed: { increment: 80 },
            urgency: "HIGH",
            timeToDepletionMin: 48,
          },
        });
        // Replenish regional warehouses via incoming airlift
        await prisma.supplier.updateMany({
          data: {
            waterStock: { increment: 2500 },
            medicalStock: { increment: 90 },
            foodStock: { increment: 1800 },
            shelterStock: { increment: 120 },
          },
        });
        await logAgentEvent({
          fromAgent: "SENTINEL",
          toAgent: "SCOUT",
          eventType: "DEFICIT_MATCH",
          severity: "WARN",
          message: `New evacuee wave arrived at ${pickA.name} & ${pickB.name}. Regional airlift restocked supply hubs.`,
          reasoning: "Continuous crisis monitoring detected fresh demand spikes requiring immediate convoy dispatch.",
        });
        await runAutonomousDispatchCycle();
      }
    }

    // Record telemetry snapshot every 2 ticks
    if (nextTick % 2 === 0) {
      const snap = await getCommandCenterSnapshot();
      const totalFulfilled = snap.reliefZones.reduce(
        (acc, z) =>
          acc +
          z.waterDelivered +
          z.medicalDelivered +
          z.foodDelivered +
          z.shelterDelivered +
          z.fuelDelivered,
        0
      );
      const totalUnmet = snap.reliefZones.reduce(
        (acc, z) =>
          acc +
          Math.max(0, z.waterNeed - z.waterDelivered) +
          Math.max(0, z.medicalNeed - z.medicalDelivered) +
          Math.max(0, z.foodNeed - z.foodDelivered) +
          Math.max(0, z.shelterNeed - z.shelterDelivered) +
          Math.max(0, z.fuelNeed - z.fuelDelivered),
        0
      );
      await prisma.telemetrySnapshot.create({
        data: {
          tick: nextTick,
          unmetDemand: totalUnmet,
          fulfilledUnits: totalFulfilled,
          activeFleet: snap.kpis.activeFleetInTransit,
          avgEta: snap.kpis.avgDeliveryEta,
          reroutesSaved: snap.simulation.autonomousReroutes,
        },
      });
    }

    return broadcastSnapshot();
  });
}

function scheduleNextTick() {
  const state = getEngineState();
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }

  state.timer = setTimeout(async () => {
    let delayMs = 1500;
    try {
      const sim = await prisma.simulationState.findUnique({
        where: { id: "singleton" },
      });
      if (sim?.isRunning) {
        await stepSimulation(false);
        const speed = sim.speedMultiplier || 1;
        delayMs = speed >= 10 ? 280 : speed >= 5 ? 550 : 1500;
      } else {
        delayMs = 1500;
      }
    } catch {
      delayMs = 2000;
    }
    scheduleNextTick();
  }, 1500);
}

export function ensureSimulationLoopStarted(): void {
  if (process.env.VERCEL === "1") return;
  const state = getEngineState();
  if (state.started) return;
  state.started = true;
  scheduleNextTick();
}

export async function tickSimulationIfDue(): Promise<CommandCenterSnapshot> {
  await ensureSeeded();
  const sim = await prisma.simulationState.findUnique({
    where: { id: "singleton" },
  });
  if (sim?.isRunning) {
    const minIntervalMs =
      sim.speedMultiplier >= 10 ? 280 : sim.speedMultiplier >= 5 ? 550 : 1400;
    const elapsedMs = Date.now() - sim.updatedAt.getTime();
    if (elapsedMs >= minIntervalMs) {
      return stepSimulation(false);
    }
  }
  return getCommandCenterSnapshot();
}

export function subscribeToStream(cb: Subscriber): () => void {
  ensureSimulationLoopStarted();
  const state = getEngineState();
  state.subscribers.add(cb);
  return () => {
    state.subscribers.delete(cb);
  };
}

export async function updateSimulationControls(params: {
  isRunning?: boolean;
  speedMultiplier?: number;
  scenarioKey?: ScenarioKey;
}): Promise<CommandCenterSnapshot> {
  return enqueue(async () => {
    if (params.scenarioKey && SCENARIOS[params.scenarioKey]) {
      const prev = await prisma.simulationState.findUnique({ where: { id: "singleton" } });
      const loc = prev
        ? { lat: prev.centerLat, lng: prev.centerLng, name: prev.locationName }
        : undefined;
      await ensureSeeded(params.scenarioKey, loc);
      return broadcastSnapshot();
    }

    await ensureSeeded();
    const updateData: { isRunning?: boolean; speedMultiplier?: number } = {};
    if (typeof params.isRunning === "boolean") {
      updateData.isRunning = params.isRunning;
    }
    if (
      typeof params.speedMultiplier === "number" &&
      [1, 5, 10].includes(params.speedMultiplier)
    ) {
      updateData.speedMultiplier = params.speedMultiplier;
    }

    await prisma.simulationState.update({
      where: { id: "singleton" },
      data: updateData,
    });

    if (typeof params.isRunning === "boolean") {
      await logAgentEvent({
        fromAgent: "OPERATOR",
        toAgent: "NETWORK",
        eventType: "SIMULATION_CONTROL",
        severity: "INFO",
        message: params.isRunning
          ? "Operator resumed autonomous multi-agent simulation loop."
          : "Operator paused live simulation telemetry.",
      });
    }

    return broadcastSnapshot();
  });
}

export async function setOperationalLocation(
  location: LocationAnchor
): Promise<CommandCenterSnapshot> {
  return enqueue(async () => {
    const prev = await prisma.simulationState.findUnique({
      where: { id: "singleton" },
    });
    const scenarioKey = (prev?.scenarioKey as ScenarioKey) || "coastal-cyclone";
    await ensureSeeded(scenarioKey, location);
    await logAgentEvent({
      fromAgent: "OPERATOR",
      toAgent: "NETWORK",
      eventType: "SIMULATION_CONTROL",
      severity: "INFO",
      message: `Operational theater relocated to ${location.name} (${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}). Regional hubs, shelters, and routes re-deployed.`,
      reasoning: "Dynamic geospatial corridor graph projected onto target regional coordinates.",
    });
    return broadcastSnapshot();
  });
}

export type ChaosType =
  | "FLASH_FLOOD_HWY9"
  | "SPIKE_MEDICAL_ZONE_C"
  | "VEHICLE_BREAKDOWN"
  | "BRIDGE_CLOSURE";

export async function injectChaosEvent(
  chaosType: ChaosType
): Promise<CommandCenterSnapshot> {
  return enqueue(async () => {
    await ensureSeeded();
    const sim = await prisma.simulationState.findUniqueOrThrow({
      where: { id: "singleton" },
    });

    if (chaosType === "FLASH_FLOOD_HWY9") {
      const nHwy9W = getRoadNodeCoord(sim.centerLat, sim.centerLng, "N_HWY9_W");
      const nHwy9E = getRoadNodeCoord(sim.centerLat, sim.centerLng, "N_HWY9_E");
      const nDepot = getRoadNodeCoord(sim.centerLat, sim.centerLng, "N_DOGPATCH");
      const nGlen = getRoadNodeCoord(sim.centerLat, sim.centerLng, "N_GLEN");
      const centerLat = (nHwy9W.lat + nHwy9E.lat) / 2;
      const centerLng = (nHwy9W.lng + nHwy9E.lng) / 2;
      const polygon = createHazardPolygon(centerLat, centerLng, 560);
      const existing = await prisma.hazardZone.findUnique({
        where: { code: "HAZ-HWY9" },
      });

      if (existing) {
        await prisma.hazardZone.update({
          where: { code: "HAZ-HWY9" },
          data: {
            active: true,
            severity: "CRITICAL",
            waterDepthM: 1.85,
            centerLat,
            centerLng,
            polygonJson: JSON.stringify(polygon),
          },
        });
      } else {
        await prisma.hazardZone.create({
          data: {
            code: "HAZ-HWY9",
            name: "Highway 9 Flash Flood Breach",
            type: "FLASH_FLOOD",
            severity: "CRITICAL",
            polygonJson: JSON.stringify(polygon),
            centerLat,
            centerLng,
            radiusMeters: 560,
            waterDepthM: 1.85,
            active: true,
            detectedBy: "SENTINEL",
          },
        });
      }

      // Guarantee at least one active Heavy Truck is on Highway 9 so the reroute loop fires visibly
      const trk04 = await prisma.vehicle.findUnique({
        where: { callsign: "TRK-04" },
      });
      if (trk04 && (trk04.status === "IDLE" || trk04.status === "DELIVERED")) {
        const hwy9Route: LatLng[] = [
          { lat: nDepot.lat, lng: nDepot.lng, nodeId: "N_DOGPATCH", label: nDepot.label },
          { lat: nHwy9E.lat, lng: nHwy9E.lng, nodeId: "N_HWY9_E", label: "Highway 9 East" },
          { lat: nHwy9W.lat, lng: nHwy9W.lng, nodeId: "N_HWY9_W", label: "Highway 9 West" },
          { lat: nGlen.lat, lng: nGlen.lng, nodeId: "N_GLEN", label: nGlen.label },
        ];
        const startPos = offsetLatLng(sim.centerLat, sim.centerLng, 3.2, -1.98);
        await prisma.vehicle.update({
          where: { id: trk04.id },
          data: {
            status: "EN_ROUTE",
            lat: startPos.lat,
            lng: startPos.lng,
            routeJson: JSON.stringify(hwy9Route),
            originalRouteJson: JSON.stringify(hwy9Route),
            waypointIndex: 1,
            segmentProgress: 0.1,
            etaMinutes: 11,
            cargoSummary: "800L Potable Water -> ZONE-F",
          },
        });
      }

      const sentinelThought = await generateAgentReasoning(
        "SENTINEL",
        "Flash flood 1.85m deep inundated Highway 9 between Cesar Chavez and Mission St.",
        "Flood depth 1.85m detected on Highway 9 corridor. Marking impassable for trucks and broadcasting exclusion polygon.",
        "Storm drain telemetry + Doppler rainfall exceeded 95mm/hr; GeoJSON hazard ring emitted."
      );

      await logAgentEvent({
        fromAgent: "SENTINEL",
        toAgent: "PATHFINDER",
        eventType: "HAZARD_DETECTED",
        severity: "CRITICAL",
        message: sentinelThought.message,
        reasoning: sentinelThought.reasoning,
        aiPowered: sentinelThought.aiPowered,
      });

      const reroutes = await runPathfinderHazardSweep("Highway 9 Flash Flood Breach");

      await logAgentEvent({
        fromAgent: "COMMANDER",
        toAgent: "NETWORK",
        eventType: "DISPATCH_APPROVED",
        severity: "SUCCESS",
        message: `Autonomous reroute consensus complete (${reroutes} convoy${reroutes === 1 ? "" : "s"} diverted via I-280/Ridgeway safe corridor).`,
        reasoning: "Zero cargo loss; delivery schedules adjusted with protected bypass corridors.",
      });
    } else if (chaosType === "SPIKE_MEDICAL_ZONE_C") {
      const zoneC = await prisma.reliefZone.findUnique({
        where: { code: "ZONE-C" },
      });
      if (zoneC) {
        await prisma.reliefZone.update({
          where: { id: zoneC.id },
          data: {
            medicalNeed: { increment: 140 },
            waterNeed: { increment: 600 },
            urgency: "CRITICAL",
            timeToDepletionMin: 16,
          },
        });

        const medHub = await prisma.supplier.findFirst({
          where: { type: "MEDICAL_HUB" },
          orderBy: { medicalStock: "desc" },
        });
        const drone = await prisma.vehicle.findFirst({
          where: { type: "MEDICAL_DRONE", status: "IDLE" },
        });
        const fallbackVehicle =
          drone ??
          (await prisma.vehicle.findFirst({ where: { status: "IDLE" } }));

        if (medHub) {
          const orderCode = `DSP-${Math.floor(400 + Math.random() * 599)}`;
          await prisma.dispatchOrder.create({
            data: {
              orderCode,
              supplierId: medHub.id,
              reliefZoneId: zoneC.id,
              vehicleId: fallbackVehicle?.id ?? null,
              resourceType: "MEDICAL",
              quantity: 95,
              priorityScore: 96.4,
              status: "PENDING_HITL",
              hitlRequired: true,
              hitlReason:
                "Medical demand spike at Zone C (16m TTD) competes with St. Jude Trauma Hospital reserve cache.",
            },
          });

          await logAgentEvent({
            fromAgent: "SCOUT",
            toAgent: "COMMANDER",
            eventType: "CHAOS_INJECTED",
            severity: "CRITICAL",
            message: `CRITICAL SPIKE: Zone C Sunset Evac Camp requests +140 trauma kits (16m time-to-depletion). Reserve contention detected with St. Jude Hospital.`,
            reasoning: `Mission Bay & Presidio trauma caches at constrained reserve; Commander escalating priority allocation [${orderCode}].`,
          });

          const cmdThought = await generateAgentReasoning(
            "COMMANDER",
            `Zone C medical demand spiked (+140 kits, TTD 16m) competing with St. Jude Trauma Hospital. Recommending 95-kit emergency dispatch [${orderCode}] for operator HITL approval.`,
            `HITL Escalation [${orderCode}]: Recommend diverting 95 trauma kits from ${medHub.code} to Zone C via ${fallbackVehicle?.callsign ?? "Reserve Drone"}. Awaiting operator confirmation.`,
            `Priority score 96.4 outweighs secondary buffer; HITL gate ensures human oversight on reserve drawdown.`
          );

          await logAgentEvent({
            fromAgent: "COMMANDER",
            toAgent: "OPERATOR",
            eventType: "HITL_ESCALATION",
            severity: "CRITICAL",
            message: cmdThought.message,
            reasoning: cmdThought.reasoning,
            aiPowered: cmdThought.aiPowered,
            metadata: { orderCode },
          });
        }
      }
    } else if (chaosType === "VEHICLE_BREAKDOWN") {
      const victim = await prisma.vehicle.findFirst({
        where: { status: { in: ["EN_ROUTE", "REROUTING"] } },
        orderBy: { callsign: "asc" },
      });

      if (victim) {
        await prisma.vehicle.update({
          where: { id: victim.id },
          data: {
            status: "DISABLED",
            speedKmh: 0,
            etaMinutes: 0,
            cargoSummary: `BREAKDOWN — ${victim.cargoSummary}`,
          },
        });

        await logAgentEvent({
          fromAgent: "FLEET",
          toAgent: "COMMANDER",
          eventType: "CHAOS_INJECTED",
          severity: "CRITICAL",
          message: `ALERT: ${victim.callsign} (${victim.name}) suffered hydraulic/axle breakdown at (${victim.lat.toFixed(4)}, ${victim.lng.toFixed(4)}). Cargo transfer required!`,
          reasoning: `Telemetry lost drive propulsion; Scout & Fleet scanning nearest standby unit for emergency cargo recovery.`,
        });

        if (victim.activeOrderId) {
          await prisma.dispatchOrder.update({
            where: { id: victim.activeOrderId },
            data: { status: "OVERRIDDEN" },
          });
        }

        // Immediately trigger autonomous replacement dispatch
        await runAutonomousDispatchCycle();
      }
    } else if (chaosType === "BRIDGE_CLOSURE") {
      const brgPt = offsetLatLng(sim.centerLat, sim.centerLng, 2.8, -0.5);
      const centerLat = brgPt.lat;
      const centerLng = brgPt.lng;
      const code = `HAZ-BRG-${Math.floor(10 + Math.random() * 89)}`;
      await prisma.hazardZone.create({
        data: {
          code,
          name: "Sector 4 Bridge Structural Failure",
          type: "BRIDGE_COLLAPSE",
          severity: "CRITICAL",
          polygonJson: JSON.stringify(
            createHazardPolygon(centerLat, centerLng, 520)
          ),
          centerLat,
          centerLng,
          radiusMeters: 520,
          waterDepthM: 0,
          active: true,
          detectedBy: "SENTINEL",
        },
      });

      await logAgentEvent({
        fromAgent: "SENTINEL",
        toAgent: "PATHFINDER",
        eventType: "HAZARD_DETECTED",
        severity: "CRITICAL",
        message: `Aftershock compromised Sector 4 Bridge span (${code}). Bridge marked impassable for all surface & boat traffic.`,
        reasoning: `Structural accelerometer array triggered critical span closure.`,
      });

      await runPathfinderHazardSweep("Sector 4 Bridge Structural Failure");
    }

    return broadcastSnapshot();
  });
}

export async function resolveHitlOrder(params: {
  orderId: string;
  decision: "APPROVE" | "OVERRIDE";
}): Promise<CommandCenterSnapshot> {
  return enqueue(async () => {
    await ensureSeeded();
    const order = await prisma.dispatchOrder.findUnique({
      where: { id: params.orderId },
      include: { supplier: true, reliefZone: true, vehicle: true },
    });

    if (!order || order.status !== "PENDING_HITL") {
      return getCommandCenterSnapshot();
    }

    const hazardsRaw = await prisma.hazardZone.findMany({
      where: { active: true },
    });
    const hazards: HazardZoneDTO[] = hazardsRaw.map((h) => ({
      ...h,
      polygon: JSON.parse(h.polygonJson) as LatLng[],
      createdAt: h.createdAt.toISOString(),
    }));

    if (params.decision === "APPROVE") {
      // Find vehicle if unassigned or busy
      let vehicle = order.vehicle;
      if (!vehicle || vehicle.status !== "IDLE") {
        vehicle = await prisma.vehicle.findFirst({
          where: { status: "IDLE" },
          orderBy: { capacityUnits: "desc" },
        });
      }

      if (vehicle) {
        const simState = await prisma.simulationState.findUnique({ where: { id: "singleton" } });
        const safe = computeSafeRoute(
          { lat: order.supplier.lat, lng: order.supplier.lng },
          { lat: order.reliefZone.lat, lng: order.reliefZone.lng },
          hazards,
          vehicle.type,
          simState ? { lat: simState.centerLat, lng: simState.centerLng } : undefined
        );

        await prisma.dispatchOrder.update({
          where: { id: order.id },
          data: {
            status: "IN_TRANSIT",
            vehicleId: vehicle.id,
            hitlDecision: "APPROVED_BY_OPERATOR",
          },
        });

        await prisma.vehicle.update({
          where: { id: vehicle.id },
          data: {
            status: "EN_ROUTE",
            lat: order.supplier.lat,
            lng: order.supplier.lng,
            activeOrderId: order.id,
            cargoSummary: `${order.quantity} ${order.resourceType} -> ${order.reliefZone.code}`,
            routeJson: JSON.stringify(safe.waypoints),
            originalRouteJson: JSON.stringify(safe.waypoints),
            waypointIndex: 0,
            segmentProgress: 0,
            etaMinutes: safe.etaMinutes,
          },
        });

        await logAgentEvent({
          fromAgent: "OPERATOR",
          toAgent: "COMMANDER",
          eventType: "OPERATOR_OVERRIDE",
          severity: "SUCCESS",
          message: `Operator APPROVED AI Plan [${order.orderCode}]: ${vehicle.callsign} launched with ${order.quantity} ${order.resourceType} to ${order.reliefZone.name} (ETA ${safe.etaMinutes}m).`,
        });
      }
    } else {
      // Operator overrides priority -> divert to St. Jude Trauma Hospital (ZONE-B) or cancel
      const altZone =
        (await prisma.reliefZone.findUnique({ where: { code: "ZONE-B" } })) ??
        order.reliefZone;

      await prisma.dispatchOrder.update({
        where: { id: order.id },
        data: {
          status: "OVERRIDDEN",
          hitlDecision: `OVERRIDDEN_TO_${altZone.code}`,
        },
      });

      await logAgentEvent({
        fromAgent: "OPERATOR",
        toAgent: "COMMANDER",
        eventType: "OPERATOR_OVERRIDE",
        severity: "WARN",
        message: `Operator OVERRODE Priority [${order.orderCode}]: Preserved reserve medical buffer for ${altZone.name}; re-queuing secondary supplier.`,
      });
    }

    return broadcastSnapshot();
  });
}

export async function createManualDispatch(params: {
  supplierId: string;
  reliefZoneId: string;
  resourceType: ResourceType;
  quantity: number;
}): Promise<CommandCenterSnapshot> {
  return enqueue(async () => {
    await ensureSeeded();

    const [supplier, zone, idleVehicle, hazardsRaw] = await Promise.all([
      prisma.supplier.findUniqueOrThrow({ where: { id: params.supplierId } }),
      prisma.reliefZone.findUniqueOrThrow({ where: { id: params.reliefZoneId } }),
      prisma.vehicle.findFirst({ where: { status: "IDLE" } }),
      prisma.hazardZone.findMany({ where: { active: true } }),
    ]);

    const hazards: HazardZoneDTO[] = hazardsRaw.map((h) => ({
      ...h,
      polygon: JSON.parse(h.polygonJson) as LatLng[],
      createdAt: h.createdAt.toISOString(),
    }));

    const orderCode = `MAN-${Math.floor(100 + Math.random() * 899)}`;
    const stockField =
      params.resourceType === "WATER"
        ? "waterStock"
        : params.resourceType === "MEDICAL"
        ? "medicalStock"
        : params.resourceType === "FOOD"
        ? "foodStock"
        : params.resourceType === "SHELTER"
        ? "shelterStock"
        : "fuelStock";

    const qty = Math.max(10, Math.min(params.quantity, supplier[stockField]));

    if (!idleVehicle) {
      await prisma.dispatchOrder.create({
        data: {
          orderCode,
          supplierId: supplier.id,
          reliefZoneId: zone.id,
          resourceType: params.resourceType,
          quantity: qty,
          priorityScore: 90,
          status: "APPROVED",
        },
      });

      await logAgentEvent({
        fromAgent: "OPERATOR",
        toAgent: "FLEET",
        eventType: "DISPATCH_APPROVED",
        severity: "WARN",
        message: `Manual order [${orderCode}] queued (${qty} ${params.resourceType} ${supplier.code} -> ${zone.code}). All vehicles currently busy; awaiting next idle unit.`,
      });
      return broadcastSnapshot();
    }

    const simState = await prisma.simulationState.findUnique({ where: { id: "singleton" } });
    const safe = computeSafeRoute(
      { lat: supplier.lat, lng: supplier.lng },
      { lat: zone.lat, lng: zone.lng },
      hazards,
      idleVehicle.type,
      simState ? { lat: simState.centerLat, lng: simState.centerLng } : undefined
    );

    const order = await prisma.dispatchOrder.create({
      data: {
        orderCode,
        supplierId: supplier.id,
        reliefZoneId: zone.id,
        vehicleId: idleVehicle.id,
        resourceType: params.resourceType,
        quantity: qty,
        priorityScore: 95,
        status: "IN_TRANSIT",
      },
    });

    await prisma.supplier.update({
      where: { id: supplier.id },
      data: { [stockField]: { decrement: qty } },
    });

    await prisma.vehicle.update({
      where: { id: idleVehicle.id },
      data: {
        status: "EN_ROUTE",
        lat: supplier.lat,
        lng: supplier.lng,
        activeOrderId: order.id,
        cargoSummary: `${qty} ${params.resourceType} -> ${zone.code}`,
        routeJson: JSON.stringify(safe.waypoints),
        originalRouteJson: JSON.stringify(safe.waypoints),
        waypointIndex: 0,
        segmentProgress: 0,
        etaMinutes: safe.etaMinutes,
      },
    });

    await logAgentEvent({
      fromAgent: "OPERATOR",
      toAgent: "PATHFINDER",
      eventType: "DISPATCH_APPROVED",
      severity: "SUCCESS",
      message: `Manual Dispatch [${orderCode}]: ${idleVehicle.callsign} carrying ${qty} ${params.resourceType} from ${supplier.name} to ${zone.name} (ETA ${safe.etaMinutes}m).`,
    });

    return broadcastSnapshot();
  });
}
