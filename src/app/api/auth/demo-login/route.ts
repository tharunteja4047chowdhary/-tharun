import { NextRequest, NextResponse } from "next/server";
import {
  DEMO_COOKIE_NAME,
  DEMO_OTP_CODE,
  signDemoSession,
} from "@/lib/demo-session";

export const dynamic = "force-dynamic";

const ROLE_PRESETS: Record<
  string,
  {
    fullName: string;
    role: "Administrator" | "Emergency Operator" | "Logistics Manager" | "Viewer";
    phone: string;
  }
> = {
  commander: {
    fullName: "Commander (Demo)",
    role: "Administrator",
    phone: "+919800000001",
  },
  logistics: {
    fullName: "Logistics Coordinator (Demo)",
    role: "Logistics Manager",
    phone: "+919800000002",
  },
  responder: {
    fullName: "Field Responder (Demo)",
    role: "Emergency Operator",
    phone: "+919800000003",
  },
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode = String(body.mode ?? "role");

    let sessionData: {
      userId: string;
      phone: string;
      fullName: string;
      role: "Administrator" | "Emergency Operator" | "Logistics Manager" | "Viewer";
    };

    if (mode === "otp") {
      const phone = String(body.phone ?? "").trim();
      const otp = String(body.otp ?? "").trim();
      const fullName = String(body.fullName ?? "").trim() || "Demo Operator";

      if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
        return NextResponse.json(
          { error: "Please enter a valid mobile number." },
          { status: 400 }
        );
      }

      if (otp !== DEMO_OTP_CODE) {
        return NextResponse.json(
          {
            error: `Invalid Demo OTP. Use test code ${DEMO_OTP_CODE} in Demo Fallback Mode.`,
          },
          { status: 401 }
        );
      }

      sessionData = {
        userId: `demo-${phone.replace(/\D/g, "")}`,
        phone,
        fullName,
        role: "Emergency Operator",
      };
    } else {
      const roleKey = String(body.roleKey ?? "commander").toLowerCase();
      const preset = ROLE_PRESETS[roleKey] ?? ROLE_PRESETS.commander;
      const customLabel = String(body.label ?? "").trim();

      sessionData = {
        userId: `demo-${roleKey}`,
        phone: preset.phone,
        fullName: customLabel || preset.fullName,
        role: preset.role,
      };
    }

    const token = await signDemoSession(sessionData);
    const res = NextResponse.json({
      ok: true,
      profile: {
        id: sessionData.userId,
        phone: sessionData.phone,
        full_name: sessionData.fullName,
        role: sessionData.role,
        isDemo: true,
      },
    });

    res.cookies.set(DEMO_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 24 * 60 * 60,
    });

    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Demo login failed" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEMO_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
