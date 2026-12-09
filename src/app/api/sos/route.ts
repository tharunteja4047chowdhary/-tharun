import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { logAgentEvent } from "@/lib/agents";
import { ensureSeeded } from "@/lib/db-seed";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const reporterName = String(body.reporterName ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const emergencyType = String(body.emergencyType ?? "FLOOD_RESCUE").trim();
    const description = String(body.description ?? "").trim();
    const lat = Number(body.lat ?? 13.0827);
    const lng = Number(body.lng ?? 80.2707);

    if (reporterName.length < 2 || phone.length < 8 || description.length < 5) {
      return NextResponse.json(
        { error: "Name, mobile number, and emergency description are required." },
        { status: 400 }
      );
    }

    // Store SOS beacon in Supabase (public INSERT allowed via RLS)
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { error: sbErr } = await supabase.from("citizen_sos_reports").insert({
      reporter_name: reporterName,
      phone,
      emergency_type: emergencyType,
      description,
      lat,
      lng,
      status: "OPEN",
    });

    if (sbErr) {
      return NextResponse.json({ error: sbErr.message }, { status: 400 });
    }

    // Also notify the active AEGIS-FLOW / Operations Centre agent stream
    await ensureSeeded();
    await logAgentEvent({
      fromAgent: "SENTINEL",
      toAgent: "COMMANDER",
      eventType: "CHAOS_INJECTED",
      severity: "CRITICAL",
      message: `PUBLIC CITIZEN SOS [${emergencyType}]: ${reporterName} (${phone}) reported "${description}" at (${lat.toFixed(4)}, ${lng.toFixed(4)}).`,
      reasoning: "Verified citizen SOS beacon ingested from public emergency portal.",
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "SOS submission failed" },
      { status: 500 }
    );
  }
}
