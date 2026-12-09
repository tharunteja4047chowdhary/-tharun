import { NextResponse } from "next/server";
import {
  ensureSimulationLoopStarted,
  getCommandCenterSnapshot,
} from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  ensureSimulationLoopStarted();
  const snapshot = await getCommandCenterSnapshot();
  return NextResponse.json(snapshot);
}
