import { NextResponse } from "next/server";
import { requireAuthorizedOperator } from "@/lib/auth-guard";
import {
  ensureSimulationLoopStarted,
  getCommandCenterSnapshot,
} from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuthorizedOperator();
  if (!auth.ok) return auth.response;

  ensureSimulationLoopStarted();
  const snapshot = await getCommandCenterSnapshot();
  return NextResponse.json(snapshot);
}
