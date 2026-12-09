import { NextRequest, NextResponse } from "next/server";
import { createManualDispatch } from "@/lib/engine";
import { ResourceType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { supplierId, reliefZoneId, resourceType, quantity } = body;
    if (!supplierId || !reliefZoneId || !resourceType) {
      return NextResponse.json(
        { error: "supplierId, reliefZoneId, and resourceType required" },
        { status: 400 }
      );
    }
    const snap = await createManualDispatch({
      supplierId,
      reliefZoneId,
      resourceType: resourceType as ResourceType,
      quantity: Number(quantity) || 250,
    });
    return NextResponse.json(snap);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Dispatch failed" },
      { status: 500 }
    );
  }
}
