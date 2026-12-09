import { NextRequest, NextResponse } from "next/server";
import {
  stepSimulation,
  updateSimulationControls,
} from "@/lib/engine";
import { ScenarioKey } from "@/lib/seed-data";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.action === "step") {
      const snap = await stepSimulation(true);
      return NextResponse.json(snap);
    }

    const snap = await updateSimulationControls({
      isRunning: typeof body.isRunning === "boolean" ? body.isRunning : undefined,
      speedMultiplier:
        typeof body.speedMultiplier === "number"
          ? body.speedMultiplier
          : undefined,
      scenarioKey:
        typeof body.scenarioKey === "string"
          ? (body.scenarioKey as ScenarioKey)
          : undefined,
    });
    return NextResponse.json(snap);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Simulation update failed" },
      { status: 400 }
    );
  }
}
