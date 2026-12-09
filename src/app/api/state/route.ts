import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedOperator } from "@/lib/auth-guard";
import {
  ensureSimulationLoopStarted,
  getCommandCenterSnapshot,
  tickSimulationIfDue,
} from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuthorizedOperator();
  if (!auth.ok) return auth.response;

  if (req.nextUrl.searchParams.get("tick") === "1") {
    const snapshot = await tickSimulationIfDue();
    return NextResponse.json(snapshot);
  }

  ensureSimulationLoopStarted();
  const snapshot = await getCommandCenterSnapshot();
  return NextResponse.json(snapshot);
}
