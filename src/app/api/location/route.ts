import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedOperator } from "@/lib/auth-guard";
import { setOperationalLocation } from "@/lib/engine";
import { resolveLocationQuery, reverseGeocodeLabel } from "@/lib/geocode";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuthorizedOperator([
    "Administrator",
    "Emergency Operator",
  ]);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();

    if (typeof body.lat === "number" && typeof body.lng === "number") {
      const name =
        typeof body.name === "string" && body.name.trim()
          ? body.name.trim()
          : await reverseGeocodeLabel(body.lat, body.lng);

      const snap = await setOperationalLocation({
        lat: body.lat,
        lng: body.lng,
        name,
      });
      return NextResponse.json(snap);
    }

    if (typeof body.query === "string" && body.query.trim()) {
      const resolved = await resolveLocationQuery(body.query);
      if (!resolved) {
        return NextResponse.json(
          {
            error:
              "Location not found. Try a city name (e.g., Chennai, Mumbai, New York) or coordinates (lat, lng).",
          },
          { status: 404 }
        );
      }
      const snap = await setOperationalLocation(resolved);
      return NextResponse.json(snap);
    }

    return NextResponse.json(
      { error: "Provide { lat, lng } or { query }" },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to set location" },
      { status: 500 }
    );
  }
}
