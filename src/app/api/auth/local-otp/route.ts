import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { DEMO_COOKIE_NAME, signDemoSession } from "@/lib/demo-session";

export const dynamic = "force-dynamic";

const CHALLENGE_COOKIE = "aegis_otp_challenge";

function getChallengeSecret(): string {
  return (
    process.env.DEMO_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "aegis-flow-local-otp-secret"
  );
}

function signChallenge(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getChallengeSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

function verifyChallenge(
  token: string | undefined
): { channel: string; identifier: string; otpHash: string; exp: number } | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", getChallengeSecret())
    .update(body)
    .digest("base64url");
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function hashOtp(identifier: string, otp: string): string {
  return crypto
    .createHmac("sha256", getChallengeSecret())
    .update(`${identifier}:${otp}`)
    .digest("hex");
}

/**
 * Generates a cryptographically random 6-digit OTP for Local OTP Simulation Mode
 * when Supabase SMS/SMTP providers are not yet configured.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const channel = body.channel === "email" ? "email" : "phone";
    const identifier = String(body.identifier ?? "").trim().toLowerCase();

    if (!identifier || identifier.length < 5) {
      return NextResponse.json(
        { error: "Valid phone number or email address is required." },
        { status: 400 }
      );
    }

    const simulatedOtp = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashOtp(identifier, simulatedOtp);
    const challengeToken = signChallenge({
      channel,
      identifier,
      otpHash,
      exp: Date.now() + 5 * 60 * 1000, // 5 minutes
    });

    const res = NextResponse.json({
      ok: true,
      simulatedOtp,
      expiresInSec: 300,
    });

    res.cookies.set(CHALLENGE_COOKIE, challengeToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 300,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Failed to generate simulated OTP." },
      { status: 500 }
    );
  }
}

/**
 * Verifies the user-entered 6-digit OTP against the signed server challenge cookie.
 */
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = String(body.identifier ?? "").trim().toLowerCase();
    const enteredOtp = String(body.otp ?? "").trim();

    if (!/^\d{6}$/.test(enteredOtp)) {
      return NextResponse.json(
        { error: "Please enter a valid 6-digit OTP code." },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const rawChallenge = cookieStore.get(CHALLENGE_COOKIE)?.value;
    const challenge = verifyChallenge(rawChallenge);

    if (!challenge) {
      return NextResponse.json(
        { error: "OTP expired or missing. Please click Resend OTP." },
        { status: 401 }
      );
    }

    if (challenge.identifier !== identifier) {
      return NextResponse.json(
        { error: "OTP does not match this phone/email. Please request a new code." },
        { status: 401 }
      );
    }

    const attemptHash = hashOtp(identifier, enteredOtp);
    if (
      attemptHash.length !== challenge.otpHash.length ||
      !crypto.timingSafeEqual(
        Buffer.from(attemptHash),
        Buffer.from(challenge.otpHash)
      )
    ) {
      return NextResponse.json(
        { error: "Incorrect OTP code. Please verify the 6-digit code and try again." },
        { status: 401 }
      );
    }

    const displayName =
      challenge.channel === "email"
        ? identifier.split("@")[0] || "Operator"
        : `Operator (${identifier.slice(-4)})`;

    const sessionToken = await signDemoSession({
      userId: `sim-${crypto.createHash("sha256").update(identifier).digest("hex").slice(0, 12)}`,
      phone: challenge.channel === "phone" ? identifier : identifier,
      fullName: displayName,
      role: "Emergency Operator",
    });

    const res = NextResponse.json({ ok: true });
    res.cookies.set(DEMO_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 24 * 60 * 60,
    });
    res.cookies.set(CHALLENGE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "OTP verification failed." },
      { status: 500 }
    );
  }
}
