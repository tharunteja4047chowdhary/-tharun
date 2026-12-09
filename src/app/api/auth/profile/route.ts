import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { DEMO_COOKIE_NAME, verifyDemoSessionToken } from "@/lib/demo-session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const demo = await verifyDemoSessionToken(
    cookieStore.get(DEMO_COOKIE_NAME)?.value
  );
  if (demo) {
    return NextResponse.json({
      needsProfile: false,
      profile: {
        id: demo.userId,
        phone: demo.phone,
        full_name: demo.fullName,
        role: demo.role,
        isDemo: true,
      },
    });
  }

  const hasSupabaseCookie = cookieStore
    .getAll()
    .some((c) => c.name.startsWith("sb-"));
  if (!hasSupabaseCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile, error: profileErr } = await supabase
    .from("profiles")
    .select("id, phone, full_name, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileErr) {
    return NextResponse.json(
      { error: profileErr.message },
      { status: 500 }
    );
  }

  if (!profile) {
    return NextResponse.json({
      needsProfile: true,
      userId: user.id,
      phone: user.phone ?? "",
    });
  }

  return NextResponse.json({
    needsProfile: false,
    profile,
  });
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const fullName = String(body.fullName ?? "").trim();

  if (fullName.length < 2 || fullName.length > 80) {
    return NextResponse.json(
      { error: "Please enter a valid full name (2-80 characters)." },
      { status: 400 }
    );
  }

  // Check if profile already exists to avoid duplicate profiles or overwriting existing role
  const { data: existing } = await supabase
    .from("profiles")
    .select("id, phone, full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ profile: existing, alreadyExists: true });
  }

  const phone = user.phone || String(body.phone ?? "").trim();
  if (!phone) {
    return NextResponse.json(
      { error: "Verified phone number missing from session." },
      { status: 400 }
    );
  }

  // Never trust client-supplied roles: self-registrations always start as Viewer (enforced by RLS too)
  const { data: created, error: insertErr } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        phone,
        full_name: fullName,
        role: "Viewer",
      },
      { onConflict: "id" }
    )
    .select("id, phone, full_name, role")
    .single();

  if (insertErr) {
    return NextResponse.json(
      { error: insertErr.message },
      { status: 400 }
    );
  }

  return NextResponse.json({ profile: created });
}
