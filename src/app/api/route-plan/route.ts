import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedOperator } from "@/lib/auth-guard";
import { haversineKm, routeDistanceKm, routeIntersectsPolygon } from "@/lib/geo";
import { prisma } from "@/lib/prisma";
import { computeSafeRoute } from "@/lib/routing";
import { HazardZoneDTO, LatLng } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuthorizedOperator();
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const { startId, destinationId, vehicleType = "HEAVY_TRUCK" } = body;

    const [sim, suppliers, zones, hazardsRaw] = await Promise.all([
      prisma.simulationState.findUnique({ where: { id: "singleton" } }),
      prisma.supplier.findMany(),
      prisma.reliefZone.findMany(),
      prisma.hazardZone.findMany({ where: { active: true } }),
    ]);

    const startSup = suppliers.find((s) => s.id === startId);
    const startZone = zones.find((z) => z.id === startId);
    const destZone = zones.find((z) => z.id === destinationId);
    const destSup = suppliers.find((s) => s.id === destinationId);

    const origin = startSup ?? startZone;
    const destination = destZone ?? destSup;
    if (!origin || !destination) {
      return NextResponse.json(
        { error: "Select valid origin and destination locations" },
        { status: 400 }
      );
    }

    const hazards: HazardZoneDTO[] = hazardsRaw.map((h) => ({
      ...h,
      polygon: JSON.parse(h.polygonJson) as LatLng[],
      createdAt: h.createdAt.toISOString(),
    }));

    const center = sim
      ? { lat: sim.centerLat, lng: sim.centerLng }
      : undefined;

    // 1. Safe primary route avoiding all blocking hazards
    const safePlan = computeSafeRoute(
      { lat: origin.lat, lng: origin.lng },
      { lat: destination.lat, lng: destination.lng },
      hazards,
      vehicleType,
      center
    );

    // 2. Unconstrained shortest baseline route (to show what closures/hazards were avoided)
    const directPlan = computeSafeRoute(
      { lat: origin.lat, lng: origin.lng },
      { lat: destination.lat, lng: destination.lng },
      [],
      vehicleType,
      center
    );

    const avoidedHazards = hazards
      .filter((h) => routeIntersectsPolygon(directPlan.waypoints, h.polygon, 0))
      .map((h) => ({
        id: h.id,
        code: h.code,
        name: h.name,
        type: h.type,
        severity: h.severity,
      }));

    // 3. Alternative safe route (using 4x4/corridor fallback if different)
    const altPlan = computeSafeRoute(
      { lat: origin.lat, lng: origin.lng },
      { lat: destination.lat, lng: destination.lng },
      hazards,
      vehicleType === "HEAVY_TRUCK" ? "ALL_TERRAIN_4X4" : "HEAVY_TRUCK",
      center
    );

    const directKm = Number(
      Math.max(
        haversineKm(origin, destination),
        routeDistanceKm(directPlan.waypoints)
      ).toFixed(2)
    );

    return NextResponse.json({
      originName: `${origin.code} · ${origin.name}`,
      destinationName: `${destination.code} · ${destination.name}`,
      vehicleType,
      primaryRoute: {
        waypoints: safePlan.waypoints,
        distanceKm: Number(safePlan.distanceKm.toFixed(2)),
        etaMinutes: safePlan.etaMinutes,
        avoidedHazards,
      },
      alternativeRoute: {
        waypoints: altPlan.waypoints,
        distanceKm: Number(altPlan.distanceKm.toFixed(2)),
        etaMinutes: altPlan.etaMinutes,
        note:
          vehicleType === "HEAVY_TRUCK"
            ? "All-Terrain 4x4 Corridor Option"
            : "Heavy Truck Bypass Option",
      },
      directBaseline: {
        waypoints: directPlan.waypoints,
        distanceKm: directKm,
        etaMinutes: directPlan.etaMinutes,
        blocked: avoidedHazards.length > 0,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Route calculation failed" },
      { status: 500 }
    );
  }
}
