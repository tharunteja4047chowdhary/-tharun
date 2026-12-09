import { NextResponse } from "next/server";
import dns from "node:dns";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { requireAuthorizedOperator } from "@/lib/auth-guard";
import { haversineKm } from "@/lib/geo";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export interface IntelligenceRecommendation {
  id: string;
  category: "PRIORITY" | "ALLOCATION" | "RESTOCK" | "ROUTE";
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  title: string;
  recommendation: string;
  reason: string;
  actionPayload?: {
    supplierId: string;
    reliefZoneId: string;
    resourceType: "WATER" | "MEDICAL" | "FOOD" | "SHELTER" | "FUEL";
    quantity: number;
  };
}

export async function POST() {
  const auth = await requireAuthorizedOperator();
  if (!auth.ok) return auth.response;

  const [sim, zones, suppliers, vehicles, hazards] = await Promise.all([
    prisma.simulationState.findUnique({ where: { id: "singleton" } }),
    prisma.reliefZone.findMany(),
    prisma.supplier.findMany(),
    prisma.vehicle.findMany(),
    prisma.hazardZone.findMany({ where: { active: true } }),
  ]);

  const criticalZones = zones
    .filter((z) => z.urgency === "CRITICAL" || z.urgency === "HIGH")
    .sort((a, b) => a.timeToDepletionMin - b.timeToDepletionMin);

  const idleVehicles = vehicles.filter((v) => v.status === "IDLE");
  const lowMedicalSuppliers = suppliers.filter((s) => s.medicalStock < 160);

  const recommendations: IntelligenceRecommendation[] = [];

  if (criticalZones[0]) {
    const z = criticalZones[0];
    const medDef = Math.max(0, z.medicalNeed - z.medicalDelivered);
    const watDef = Math.max(0, z.waterNeed - z.waterDelivered);
    const resType = medDef > 15 ? "MEDICAL" : "WATER";
    const bestSup = [...suppliers].sort(
      (a, b) => haversineKm(a, z) - haversineKm(b, z)
    )[0];

    if (bestSup) {
      recommendations.push({
        id: "rec-priority-1",
        category: "PRIORITY",
        severity: "CRITICAL",
        title: `Prioritize ${z.code} (${z.name})`,
        recommendation: `Authorize immediate ${resType} dispatch (${resType === "MEDICAL" ? Math.min(80, medDef) : Math.min(800, watDef)} units) from ${bestSup.code} to ${z.code}.`,
        reason: `${z.code} has the shortest time-to-depletion (${z.timeToDepletionMin}m) with ${z.vulnerableCount} vulnerable residents and ${z.urgency} severity.`,
        actionPayload: {
          supplierId: bestSup.id,
          reliefZoneId: z.id,
          resourceType: resType,
          quantity: resType === "MEDICAL" ? Math.max(20, Math.min(80, medDef)) : Math.max(100, Math.min(800, watDef)),
        },
      });
    }
  }

  if (criticalZones[1] && idleVehicles[0]) {
    const z2 = criticalZones[1];
    const sup = [...suppliers].sort((a, b) => b.waterStock - a.waterStock)[0];
    if (sup) {
      recommendations.push({
        id: "rec-alloc-2",
        category: "ALLOCATION",
        severity: "HIGH",
        title: `Deploy Standby ${idleVehicles[0].callsign} (${idleVehicles[0].type})`,
        recommendation: `Assign idle ${idleVehicles[0].callsign} to haul 600L potable water from ${sup.code} to ${z2.code}.`,
        reason: `${idleVehicles.length} vehicles are currently idle on standby while ${z2.code} reports ${z2.urgency} need (${Math.max(0, z2.waterNeed - z2.waterDelivered)}L deficit).`,
        actionPayload: {
          supplierId: sup.id,
          reliefZoneId: z2.id,
          resourceType: "WATER",
          quantity: 600,
        },
      });
    }
  }

  if (lowMedicalSuppliers.length > 0) {
    recommendations.push({
      id: "rec-restock-3",
      category: "RESTOCK",
      severity: "HIGH",
      title: `Restock Low Medical Cache (${lowMedicalSuppliers.map((s) => s.code).join(", ")})`,
      recommendation: `Schedule regional airlift replenishment of +250 trauma kits to ${lowMedicalSuppliers[0].name}.`,
      reason: `Current medical inventory (${lowMedicalSuppliers[0].medicalStock} kits) is below the 160-kit safety reserve for sustained disaster surges.`,
    });
  }

  if (hazards.length > 0) {
    recommendations.push({
      id: "rec-route-4",
      category: "ROUTE",
      severity: "MEDIUM",
      title: `Maintain Detours Around ${hazards[0].name}`,
      recommendation: `Route surface heavy trucks via Ridgeway / I-280 corridors and reserve Aerial Drones / Rescue Boats for ${hazards[0].type.replace(/_/g, " ")} sectors.`,
      reason: `${hazards.length} active hazard polygons (${hazards.filter((h) => h.severity === "CRITICAL").length} CRITICAL) intersect primary low-lying arteries.`,
    });
  }

  let situationSummary = `Operating in ${sim?.locationName ?? "Active Theater"} with ${hazards.length} active hazards, ${criticalZones.length} high-priority relief zones, and ${idleVehicles.length}/${vehicles.length} standby units ready for authorized human dispatch.`;
  let aiPowered = false;

  const key = process.env.GEMINI_API_KEY?.trim();
  if (key) {
    try {
      try {
        dns.setDefaultResultOrder("ipv4first");
      } catch {
        // ignore
      }
      const genAI = new GoogleGenerativeAI(key);
      const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash-lite" });
      const prompt = `Summarize the emergency logistics situation in 2 concise sentences for an Emergency Operations Commander.
Region: ${sim?.locationName}
Active hazards: ${hazards.map((h) => `${h.name} (${h.severity})`).join("; ")}
Top critical zones: ${criticalZones.slice(0, 3).map((z) => `${z.code} TTD ${z.timeToDepletionMin}m`).join("; ")}
Idle vehicles: ${idleVehicles.length}/${vehicles.length}.`;

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), 4000)
      );
      const res = await Promise.race([
        model.generateContent(prompt),
        timeoutPromise,
      ]);
      const txt = res.response.text().trim();
      if (txt) {
        situationSummary = txt;
        aiPowered = true;
      }
    } catch {
      // Deterministic summary fallback
    }
  }

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    aiPowered,
    situationSummary,
    recommendations,
  });
}
