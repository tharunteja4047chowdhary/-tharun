"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  Siren,
  Sparkles,
  UserCheck,
} from "lucide-react";
import {
  FORCE_LOCAL_OTP_SIMULATION,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "@/lib/auth-config";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const COUNTRY_CODES = [
  { code: "+91", label: "India (+91)" },
  { code: "+1", label: "USA / Canada (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+65", label: "Singapore (+65)" },
  { code: "+971", label: "UAE (+971)" },
];

type AuthChannel = "phone" | "email";
type AuthStep = "input" | "otp" | "profile";

export default function AegisFlowLoginPage() {
  const supabase = useRef(createClient()).current;

  const [channel, setChannel] = useState<AuthChannel>("phone");
  const [step, setStep] = useState<AuthStep>("input");

  // Phone inputs
  const [countryCode, setCountryCode] = useState("+91");
  const [mobileNumber, setMobileNumber] = useState("");

  // Email input
  const [emailInput, setEmailInput] = useState("");

  // Active challenge target
  const [targetIdentifier, setTargetIdentifier] = useState("");
  const [isLocalSimulated, setIsLocalSimulated] = useState(false);

  // 6-digit OTP state
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [countdown, setCountdown] = useState(0);

  // New Supabase user profile completion
  const [fullName, setFullName] = useState("");

  // UI feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [simToast, setSimToast] = useState<string | null>(null);

  // Only check profile if browser already holds a Supabase session in memory (avoids 401 console errors)
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted || !session) return;
      const profRes = await fetch("/api/auth/profile");
      if (!mounted || !profRes.ok) return;
      const profData = await profRes.json();
      if (profData.needsProfile) {
        setTargetIdentifier(session.user.phone || session.user.email || "");
        setChannel(session.user.email && !session.user.phone ? "email" : "phone");
        setStep("profile");
      } else if (profData.profile) {
        window.location.assign("/");
      }
    });
    return () => {
      mounted = false;
    };
  }, [supabase]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const validateTarget = (): { ch: AuthChannel; id: string } | null => {
    if (channel === "phone") {
      const cleaned = mobileNumber.replace(/\D/g, "");
      if (countryCode === "+91") {
        if (!/^[6-9]\d{9}$/.test(cleaned)) {
          setError(
            "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9."
          );
          return null;
        }
      } else if (cleaned.length < 7 || cleaned.length > 14) {
        setError("Enter a valid mobile number (7–14 digits).");
        return null;
      }
      return { ch: "phone", id: `${countryCode}${cleaned}` };
    }

    const email = emailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError("Please enter a valid email address.");
      return null;
    }
    return { ch: "email", id: email };
  };

  const enterLocalSimulatedOtp = async (
    ch: AuthChannel,
    identifier: string,
    providerReason: string
  ): Promise<boolean> => {
    const res = await fetch("/api/auth/local-otp", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: ch, identifier }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setError(err.error || "Unable to generate simulated OTP.");
      return false;
    }
    const data = await res.json();
    setIsLocalSimulated(true);
    setTargetIdentifier(identifier);
    setOtpDigits(["", "", "", "", "", ""]);
    setCountdown(OTP_RESEND_COOLDOWN_SECONDS);
    setStep("otp");
    setSimToast(
      `${providerReason} — Simulated OTP sent to ${identifier}: ${data.simulatedOtp}`
    );
    setTimeout(() => otpRefs.current[0]?.focus(), 80);
    return true;
  };

  const sendOtp = async (ch: AuthChannel, identifier: string) => {
    setError(null);
    setSimToast(null);
    setLoading(true);
    try {
      const guardBody = ch === "phone" ? { phone: identifier } : { email: identifier };
      const guardRes = await fetch("/api/auth/otp-guard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(guardBody),
      });
      if (!guardRes.ok) {
        const gErr = await guardRes.json().catch(() => ({}));
        setError(gErr.error || "Invalid mobile number or email address.");
        return;
      }

      if (FORCE_LOCAL_OTP_SIMULATION) {
        await enterLocalSimulatedOtp(
          ch,
          identifier,
          ch === "phone"
            ? "Local OTP Simulation Mode"
            : "Local Email OTP Simulation Mode"
        );
        return;
      }

      // Attempt real Supabase Auth OTP delivery
      const otpResult =
        ch === "phone"
          ? await supabase.auth.signInWithOtp({ phone: identifier })
          : await supabase.auth.signInWithOtp({
              email: identifier,
              options: { shouldCreateUser: true },
            });

      if (otpResult.error) {
        const msg = otpResult.error.message.toLowerCase();
        const isProviderUnconfigured =
          msg.includes("unsupported") ||
          msg.includes("provider") ||
          msg.includes("disabled") ||
          msg.includes("smtp") ||
          msg.includes("rate limit") ||
          msg.includes("sms") ||
          msg.includes("not authorized") ||
          msg.includes("invalid");

        if (isProviderUnconfigured) {
          const reason =
            ch === "phone"
              ? "SMS Provider not configured in Supabase yet"
              : "Email/SMTP provider limit or unconfigured in Supabase";
          await enterLocalSimulatedOtp(ch, identifier, reason);
          return;
        }

        setError(otpResult.error.message);
        return;
      }

      // Real OTP sent by Supabase
      setIsLocalSimulated(false);
      setTargetIdentifier(identifier);
      setOtpDigits(["", "", "", "", "", ""]);
      setCountdown(OTP_RESEND_COOLDOWN_SECONDS);
      setStep("otp");
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
    } catch {
      await enterLocalSimulatedOtp(
        ch,
        identifier,
        "Supabase Auth unreachable"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = validateTarget();
    if (!valid) return;
    await sendOtp(valid.ch, valid.id);
  };

  const handleOtpChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      otpRefs.current[Math.min(5, chars.length - 1)]?.focus();
      return;
    }

    const digit = clean.slice(-1);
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
    if (pasted.length > 0) {
      e.preventDefault();
      const next = ["", "", "", "", "", ""];
      pasted.split("").forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      otpRefs.current[Math.min(5, pasted.length - 1)]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const synced = [0, 1, 2, 3, 4, 5].map((i) => {
      const refVal = otpRefs.current[i]?.value?.replace(/\D/g, "").slice(-1) ?? "";
      return otpDigits[i] || refVal;
    });
    const enteredOtp = synced.join("");

    if (enteredOtp.length !== 6) {
      setError("Please enter all 6 digits of your verification code.");
      return;
    }

    setLoading(true);
    try {
      if (isLocalSimulated) {
        const res = await fetch("/api/auth/local-otp", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: targetIdentifier,
            otp: enteredOtp,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setError(err.error || "Invalid or expired OTP code.");
          return;
        }
        window.location.assign("/");
        return;
      }

      // Live Supabase OTP verification
      const verifyResult =
        channel === "phone"
          ? await supabase.auth.verifyOtp({
              phone: targetIdentifier,
              token: enteredOtp,
              type: "sms",
            })
          : await supabase.auth.verifyOtp({
              email: targetIdentifier,
              token: enteredOtp,
              type: "email",
            });

      if (verifyResult.error || !verifyResult.data.session) {
        setError(
          verifyResult.error?.message || "Invalid or expired OTP code."
        );
        return;
      }

      const profRes = await fetch("/api/auth/profile");
      if (profRes.ok) {
        const profData = await profRes.json();
        if (profData.needsProfile) {
          setStep("profile");
          return;
        }
      }

      window.location.assign("/");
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
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: channel === "phone" ? targetIdentifier : undefined,
          email: channel === "email" ? targetIdentifier : undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || "Unable to save operator profile.");
        return;
      }
      window.location.assign("/");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070B14] relative overflow-hidden flex items-center justify-center p-4">
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-indigo-500/15 blur-3xl" />

      {/* Simulated OTP Toast Notification Banner */}
      {simToast && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 rounded-xl border border-amber-400/50 bg-[#141A2B]/95 backdrop-blur-md px-4 py-3 text-xs text-amber-100 shadow-2xl flex items-start gap-2.5">
          <Sparkles className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">{simToast}</div>
        </div>
      )}

      <div className="w-full max-w-md space-y-4 relative z-10">
        <div className="rounded-2xl border border-slate-700/60 bg-[#0D1425]/85 backdrop-blur-xl p-6 sm:p-7 shadow-[0_20px_60px_rgba(0,0,0,0.65)] space-y-5">
          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-[0_0_24px_rgba(6,182,212,0.4)] shrink-0">
              <ShieldAlert className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white">
                EMERGENCY OPERATIONS CENTRE
              </h1>
              <p className="text-[11px] text-cyan-300/90 font-mono">
                RescueNet / AEGIS-FLOW Access
              </p>
            </div>
          </div>

          {/* Two Authentication Tabs: Mobile OTP & Email OTP */}
          {step === "input" && (
            <div className="grid grid-cols-2 gap-1 bg-[#080D1A] border border-slate-800 rounded-xl p-1">
              <button
                type="button"
                onClick={() => {
                  setChannel("phone");
                  setError(null);
                }}
                className={cn(
                  "py-2 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5",
                  channel === "phone"
                    ? "bg-gradient-to-r from-cyan-500/25 to-blue-600/25 text-white border border-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Phone className="h-3.5 w-3.5 text-cyan-400" />
                Mobile OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannel("email");
                  setError(null);
                }}
                className={cn(
                  "py-2 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5",
                  channel === "email"
                    ? "bg-gradient-to-r from-cyan-500/25 to-blue-600/25 text-white border border-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Mail className="h-3.5 w-3.5 text-cyan-400" />
                Email OTP
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/45 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: MOBILE OR EMAIL INPUT */}
          {step === "input" && (
            <form onSubmit={handleSendOtpSubmit} className="space-y-4">
              {channel === "phone" ? (
                <>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Mobile Number OTP Login
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Enter any valid mobile number to receive a 6-digit SMS OTP.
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
                </>
              ) : (
                <>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Email OTP Login
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Enter your email address to receive a 6-digit verification code.
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                      Email Address
                    </label>
                    <div className="flex items-center bg-[#080D1A] border border-slate-700/80 rounded-xl overflow-hidden focus-within:border-cyan-400">
                      <input
                        type="email"
                        autoComplete="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="operator@domain.com"
                        className="flex-1 bg-transparent px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
                        required
                      />
                      <Mail className="h-4 w-4 text-slate-500 mr-3" />
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(6,182,212,0.3)] transition"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Sending OTP...
                  </>
                ) : (
                  "Send OTP"
                )}
              </button>
            </form>
          )}

          {/* STEP 2: 6-DIGIT OTP VERIFICATION SCREEN */}
          {step === "otp" && (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Verify 6-Digit Code
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("input");
                      setError(null);
                      setSimToast(null);
                    }}
                    className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 shrink-0"
                  >
                    <ArrowLeft className="h-3 w-3" />{" "}
                    {channel === "phone" ? "Change Number" : "Change Email"}
                  </button>
                </div>
                <p className="text-xs text-slate-400 mt-1 break-all">
                  Enter the 6-digit code sent to{" "}
                  <span className="font-mono text-white">{targetIdentifier}</span>
                </p>
              </div>

              <div className="grid grid-cols-6 gap-2" onPaste={handleOtpPaste}>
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
                <span className="text-slate-400">Didn&apos;t receive the code?</span>
                {countdown > 0 ? (
                  <span className="font-mono text-slate-400">
                    Resend in {countdown}s
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => sendOtp(channel, targetIdentifier)}
                    className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-medium"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}

          {/* STEP 3: NEW SUPABASE USER PROFILE COMPLETION */}
          {step === "profile" && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono">
                <UserCheck className="h-4 w-4" />
                Verified: {targetIdentifier}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Complete Operator Profile
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Enter your full name to register your operator profile.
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
