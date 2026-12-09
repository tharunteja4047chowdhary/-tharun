import { NextRequest, NextResponse } from "next/server";
import { USE_DEMO_OTP } from "@/lib/auth-config";
import { checkAndConsumeOtpRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  if (USE_DEMO_OTP) {
    return NextResponse.json({
      phoneEnabled: false,
      smsProvider: "demo",
      demoMode: true,
    });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`,
      {
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        },
        cache: "no-store",
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({
        phoneEnabled: Boolean(data?.external?.phone),
        smsProvider: String(data?.sms_provider ?? "none"),
      });
    }
  } catch {
    // Ignore network check error
  }
  return NextResponse.json({ phoneEnabled: null, smsProvider: "unknown" });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const phone = String(body.phone ?? "").trim();

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return NextResponse.json(
        { error: "Invalid E.164 mobile number format." },
        { status: 400 }
      );
    }

    if (phone.startsWith("+91") && !/^\+91[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json(
        {
          error:
            "Invalid Indian mobile number. Must be 10 digits starting with 6, 7, 8, or 9.",
        },
        { status: 400 }
      );
    }

    if (USE_DEMO_OTP) {
      return NextResponse.json({ allowed: true, demoMode: true });
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const rate = checkAndConsumeOtpRateLimit(phone, ip);

    if (!rate.allowed) {
      return NextResponse.json(
        { error: rate.reason, retryAfterSec: rate.retryAfterSec },
        { status: 429 }
      );
    }

    return NextResponse.json({ allowed: true });
  } catch {
    return NextResponse.json(
      { error: "Invalid OTP guard request." },
      { status: 400 }
    );
  }
}
