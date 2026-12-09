import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedOperator } from "@/lib/auth-guard";
import { ChaosType, injectChaosEvent } from "@/lib/engine";

export const dynamic = "force-dynamic";

const ALLOWED_CHAOS: ChaosType[] = [
  "FLASH_FLOOD_HWY9",
  "SPIKE_MEDICAL_ZONE_C",
  "VEHICLE_BREAKDOWN",
  "BRIDGE_CLOSURE",
];

export async function POST(req: NextRequest) {
  const auth = await requireAuthorizedOperator([
    "Administrator",
    "Emergency Operator",
  ]);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const chaosType = body.chaosType as ChaosType;
    if (!ALLOWED_CHAOS.includes(chaosType)) {
      return NextResponse.json(
        { error: "Invalid chaosType" },
        { status: 400 }
      );
    }
    const snap = await injectChaosEvent(chaosType);
    return NextResponse.json(snap);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Chaos injection failed" },
      { status: 500 }
    );
  }
}
