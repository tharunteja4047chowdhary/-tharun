import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedOperator } from "@/lib/auth-guard";
import { resolveHitlOrder } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuthorizedOperator([
    "Administrator",
    "Emergency Operator",
  ]);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const { orderId, decision } = body;
    if (!orderId || (decision !== "APPROVE" && decision !== "OVERRIDE")) {
      return NextResponse.json(
        { error: "orderId and decision (APPROVE | OVERRIDE) required" },
        { status: 400 }
      );
    }
    const snap = await resolveHitlOrder({ orderId, decision });
    return NextResponse.json(snap);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "HITL resolution failed" },
      { status: 500 }
    );
  }
}
