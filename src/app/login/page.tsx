"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Phone,
  RefreshCw,
  ShieldAlert,
  Siren,
  UserCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const COUNTRY_CODES = [
  { code: "+91", label: "India (+91)" },
  { code: "+1", label: "USA / Canada (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+65", label: "Singapore (+65)" },
  { code: "+971", label: "UAE (+971)" },
];

type AuthStep = "phone" | "otp" | "profile";

export default function OperatorPhoneLoginPage() {
  const router = useRouter();
  const supabase = useRef(createClient()).current;

  const [step, setStep] = useState<AuthStep>("phone");
  const [countryCode, setCountryCode] = useState("+91");
  const [mobileNumber, setMobileNumber] = useState("");
  const [formattedPhone, setFormattedPhone] = useState("");

  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [countdown, setCountdown] = useState(0);

  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [phoneConfigStatus, setPhoneConfigStatus] = useState<{
    phoneEnabled: boolean | null;
    smsProvider: string;
  } | null>(null);

  // Check if user is already signed in or needs profile completion
  useEffect(() => {
    fetch("/api/auth/otp-guard")
      .then((r) => r.json())
      .then((d) => setPhoneConfigStatus(d))
      .catch(() => undefined);

    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const profRes = await fetch("/api/auth/profile");
      if (profRes.ok) {
        const profData = await profRes.json();
        if (profData.needsProfile) {
          setFormattedPhone(user.phone ?? "");
          setStep("profile");
        } else {
          router.replace("/");
        }
      }
    });
  }, [router, supabase]);

  // 60-second resend countdown
  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const validatePhone = (): string | null => {
    const cleaned = mobileNumber.replace(/\D/g, "");
    if (countryCode === "+91") {
      if (!/^[6-9]\d{9}$/.test(cleaned)) {
        setError(
          "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9."
        );
        return null;
      }
    } else if (cleaned.length < 7 || cleaned.length > 14) {
      setError("Please enter a valid mobile number (7–14 digits).");
      return null;
    }
    return `${countryCode}${cleaned}`;
  };

  const sendOtpRequest = async (phoneE164: string) => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      // Server-side rate limit + phone format verification
      const guardRes = await fetch("/api/auth/otp-guard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phoneE164 }),
      });
      if (!guardRes.ok) {
        const guardErr = await guardRes.json().catch(() => ({}));
        setError(guardErr.error || "Rate limit exceeded. Please wait.");
        return false;
      }

      const { error: otpErr } = await supabase.auth.signInWithOtp({
        phone: phoneE164,
      });

      if (otpErr) {
        setError(otpErr.message);
        return false;
      }

      setFormattedPhone(phoneE164);
      setOtpDigits(["", "", "", "", "", ""]);
      setCountdown(60);
      setStep("otp");
      setInfo(`A 6-digit SMS verification code was sent to ${phoneE164}.`);
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
      return true;
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    const phoneE164 = validatePhone();
    if (!phoneE164) return;
    await sendOtpRequest(phoneE164);
  };

  const handleOtpChange = (index: number, val: string) => {
    const digit = val.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted.length === 6) {
      e.preventDefault();
      setOtpDigits(pasted.split(""));
      otpRefs.current[5]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const enteredOTP = otpDigits.join("");
    if (enteredOTP.length !== 6) {
      setError("Please enter all 6 digits of your SMS OTP.");
      return;
    }

    setLoading(true);
    try {
      const { data, error: verifyErr } = await supabase.auth.verifyOtp({
        phone: formattedPhone,
        token: enteredOTP,
        type: "sms",
      });

      if (verifyErr || !data.session) {
        setError(verifyErr?.message || "Invalid or expired OTP code.");
        return;
      }

      // Check whether this user already has a profile or is a new registration
      const profRes = await fetch("/api/auth/profile");
      if (profRes.ok) {
        const profData = await profRes.json();
        if (profData.needsProfile) {
          setStep("profile");
          return;
        }
      }

      router.replace("/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError("Please enter your full name (minimum 2 characters).");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: formattedPhone,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || "Unable to save operator profile.");
        return;
      }
      router.replace("/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070B14] relative overflow-hidden flex items-center justify-center p-4">
      {/* Subtle tactical background glow */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-indigo-500/15 blur-3xl" />

      <div className="w-full max-w-md space-y-4 relative z-10">
        {/* Glassmorphism Auth Card */}
        <div className="rounded-2xl border border-slate-700/60 bg-[#0D1425]/85 backdrop-blur-xl p-6 sm:p-8 shadow-[0_20px_60px_rgba(0,0,0,0.65)] space-y-6">
          {/* Header */}
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-[0_0_24px_rgba(6,182,212,0.4)] shrink-0">
              <ShieldAlert className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">
                EMERGENCY OPERATIONS CENTRE
              </h1>
              <p className="text-xs text-cyan-300/90 font-mono">
                Mobile OTP Access · RescueNet / AEGIS-FLOW
              </p>
            </div>
          </div>

          {/* Transparent Supabase Phone Auth Configuration Warning if disabled */}
          {phoneConfigStatus && phoneConfigStatus.phoneEnabled === false && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
              <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Supabase Phone Auth Is Currently Disabled
              </div>
              <p className="text-[11px] leading-relaxed text-amber-100/85">
                In your Supabase Dashboard (<b>Authentication → Providers → Phone</b>), enable{" "}
                <b>Phone</b> and configure your SMS provider (currently set to{" "}
                <code className="text-amber-300">{phoneConfigStatus.smsProvider}</code>) or add
                Supabase Test Phone Numbers so real SMS OTP delivery succeeds.
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          {info && !error && (
            <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-200">
              {info}
            </div>
          )}

          {/* STEP 1: MOBILE NUMBER ENTRY */}
          {step === "phone" && (
            <form onSubmit={handleContinue} className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Sign In / Register with Mobile Number
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Enter your mobile number to receive a 6-digit SMS verification code.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                    Country Code
                  </label>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-full bg-[#080D1A] border border-slate-700/80 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                    Mobile Number
                  </label>
                  <div className="flex items-center bg-[#080D1A] border border-slate-700/80 rounded-xl overflow-hidden focus-within:border-cyan-400">
                    <span className="px-3 py-2.5 text-sm font-mono text-cyan-300 bg-slate-900/70 border-r border-slate-800">
                      {countryCode}
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={mobileNumber}
                      onChange={(e) =>
                        setMobileNumber(e.target.value.replace(/[^\d\s-]/g, ""))
                      }
                      placeholder={countryCode === "+91" ? "98765 43210" : "Phone number"}
                      className="flex-1 bg-transparent px-3 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none"
                      required
                    />
                    <Phone className="h-4 w-4 text-slate-500 mr-3" />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(6,182,212,0.3)] transition"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Sending SMS OTP...
                  </>
                ) : (
                  "Continue"
                )}
              </button>
            </form>
          )}

          {/* STEP 2: SEPARATE 6-DIGIT OTP VERIFICATION SCREEN */}
          {step === "otp" && (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">
                    Enter 6-Digit Verification Code
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("phone");
                      setError(null);
                      setInfo(null);
                    }}
                    className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300"
                  >
                    <ArrowLeft className="h-3 w-3" /> Change Mobile Number
                  </button>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Verifying <span className="font-mono text-white">{formattedPhone}</span>
                </p>
              </div>

              {/* Six OTP Digit Boxes */}
              <div
                className="grid grid-cols-6 gap-2"
                onPaste={handleOtpPaste}
              >
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`OTP digit ${idx + 1}`}
                    className={cn(
                      "h-12 text-center text-lg font-mono font-bold rounded-xl bg-[#080D1A] border text-white focus:outline-none transition",
                      digit
                        ? "border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.2)]"
                        : "border-slate-700 focus:border-cyan-400"
                    )}
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(6,182,212,0.3)] transition"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Verifying OTP...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Verify OTP
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-400">Didn&apos;t receive the SMS?</span>
                {countdown > 0 ? (
                  <span className="font-mono text-slate-400">
                    Resend in {countdown}s
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => sendOtpRequest(formattedPhone)}
                    className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-medium"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}

          {/* STEP 3: NEW USER FULL NAME REGISTRATION */}
          {step === "profile" && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono">
                <UserCheck className="h-4 w-4" />
                Mobile Verified: {formattedPhone}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Complete Operator Profile
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Enter your full name to register your account. New accounts start with{" "}
                  <b className="text-slate-200">Viewer</b> clearance until upgraded by an Administrator.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Tharun Teja"
                  className="w-full bg-[#080D1A] border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 text-sm font-semibold text-white transition"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Creating Profile...
                  </>
                ) : (
                  "Enter Operations Centre"
                )}
              </button>
            </form>
          )}
        </div>

        {/* Public Citizen SOS Link */}
        <div className="text-center">
          <Link
            href="/sos"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-300 transition"
          >
            <Siren className="h-3.5 w-3.5" /> Public Citizen SOS Emergency Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
