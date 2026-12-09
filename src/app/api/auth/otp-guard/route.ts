import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (typeof body.phone === "string") {
      const phone = body.phone.trim();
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
      return NextResponse.json({ allowed: true });
    }

    if (typeof body.email === "string") {
      const email = body.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return NextResponse.json(
          { error: "Please enter a valid email address." },
          { status: 400 }
        );
      }
      return NextResponse.json({ allowed: true });
    }

    return NextResponse.json(
      { error: "Provide a valid phone number or email address." },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid OTP request payload." },
      { status: 400 }
    );
  }
}
