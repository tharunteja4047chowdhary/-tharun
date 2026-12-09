"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Phone,
  RefreshCw,
  Shield,
  ShieldAlert,
  Siren,
  Sparkles,
  Truck,
  UserCheck,
  Zap,
} from "lucide-react";
import { DEMO_TEST_OTP, USE_DEMO_OTP } from "@/lib/auth-config";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const COUNTRY_CODES = [
  { code: "+91", label: "India (+91)" },
  { code: "+1", label: "USA / Canada (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+65", label: "Singapore (+65)" },
  { code: "+971", label: "UAE (+971)" },
];

type AuthTab = "mobile" | "demo-roles";
type AuthStep = "phone" | "otp" | "profile";

export default function OperatorPhoneLoginPage() {
  const supabase = useRef(createClient()).current;

  const [authTab, setAuthTab] = useState<AuthTab>("mobile");
  const [step, setStep] = useState<AuthStep>("phone");
  const [countryCode, setCountryCode] = useState("+91");
  const [mobileNumber, setMobileNumber] = useState("");
  const [formattedPhone, setFormattedPhone] = useState("");
  const [demoOtpFallback, setDemoOtpFallback] = useState(USE_DEMO_OTP);

  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [countdown, setCountdown] = useState(0);

  const [fullName, setFullName] = useState("");
  const [demoOperatorLabel, setDemoOperatorLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [phoneEnabledLive, setPhoneEnabledLive] = useState<boolean | null>(null);

  const showError = (msg: string) => {
    setError(msg);
    setToastError(msg);
  };

  useEffect(() => {
    if (!toastError) return;
    const t = setTimeout(() => setToastError(null), 5000);
    return () => clearTimeout(t);
  }, [toastError]);

  useEffect(() => {
    fetch("/api/auth/otp-guard")
      .then((r) => r.json())
      .then((d) => {
        const enabled = Boolean(d?.phoneEnabled);
        setPhoneEnabledLive(enabled);
        if (USE_DEMO_OTP || !enabled) {
          setDemoOtpFallback(true);
        }
      })
      .catch(() => undefined);

    fetch("/api/auth/profile")
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((profData) => {
        if (!profData) return;
        if (profData.needsProfile) {
          setFormattedPhone(profData.phone ?? "");
          setStep("profile");
        } else if (profData.profile) {
          window.location.assign("/");
        }
      })
      .catch(() => undefined);
  }, []);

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
        showError(
          "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9."
        );
        return null;
      }
    } else if (cleaned.length < 7 || cleaned.length > 14) {
      showError("Please enter a valid mobile number (7–14 digits).");
      return null;
    }
    return `${countryCode}${cleaned}`;
  };

  const activateDemoOtpStep = (phoneE164: string) => {
    setDemoOtpFallback(true);
    setFormattedPhone(phoneE164);
    setOtpDigits(DEMO_TEST_OTP.split(""));
    setCountdown(60);
    setStep("otp");
    setInfo(
      `Demo OTP Fallback active for ${phoneE164}. Auto-filled test OTP ${DEMO_TEST_OTP}.`
    );
  };

  const sendOtpRequest = async (phoneE164: string) => {
    setError(null);
    setToastError(null);
    setInfo(null);
    setLoading(true);
    try {
      const guardRes = await fetch("/api/auth/otp-guard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phoneE164 }),
      });
      if (!guardRes.ok) {
        const guardErr = await guardRes.json().catch(() => ({}));
        showError(guardErr.error || "Rate limit exceeded. Please wait.");
        return false;
      }

      // Direct Demo OTP path when USE_DEMO_OTP = true
      if (USE_DEMO_OTP) {
        activateDemoOtpStep(phoneE164);
        return true;
      }

      // Live Supabase Phone Auth (when USE_DEMO_OTP = false)
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        phone: phoneE164,
      });

      if (otpErr) {
        const msg = otpErr.message.toLowerCase();
        const isUnsupported =
          msg.includes("unsupported") ||
          msg.includes("provider") ||
          msg.includes("disabled") ||
          msg.includes("sms");

        if (isUnsupported) {
          activateDemoOtpStep(phoneE164);
          return true;
        }

        showError(otpErr.message);
        return false;
      }

      setDemoOtpFallback(false);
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
    setToastError(null);

    // Read both React state AND live DOM input refs to prevent stale controlled-input mismatches
    const syncedDigits = [0, 1, 2, 3, 4, 5].map((i) => {
      const refVal = otpRefs.current[i]?.value?.replace(/\D/g, "").slice(-1) ?? "";
      return otpDigits[i] || refVal;
    });
    const enteredOTP = syncedDigits.join("");
    if (enteredOTP !== otpDigits.join("")) {
      setOtpDigits(syncedDigits);
    }

    if (enteredOTP.length !== 6) {
      showError("Please enter all 6 digits of your verification code.");
      return;
    }

    const isDemoActive = USE_DEMO_OTP || demoOtpFallback || phoneEnabledLive === false;

    setLoading(true);
    try {
      if (isDemoActive) {
        if (enteredOTP !== DEMO_TEST_OTP) {
          showError(`Invalid Demo OTP "${enteredOTP}". Enter ${DEMO_TEST_OTP} to sign in.`);
          return;
        }

        const res = await fetch("/api/auth/demo-login", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "otp",
            phone: formattedPhone || `${countryCode}${mobileNumber.replace(/\D/g, "")}`,
            otp: enteredOTP,
          }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showError(err.error || "Demo OTP verification failed.");
          return;
        }

        window.location.assign("/");
        return;
      }

      // Live Supabase SMS verification (when USE_DEMO_OTP = false & Twilio configured)
      const { data, error: verifyErr } = await supabase.auth.verifyOtp({
        phone: formattedPhone,
        token: enteredOTP,
        type: "sms",
      });

      if (verifyErr || !data.session) {
        showError(verifyErr?.message || "Invalid or expired OTP code.");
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
    } catch (err) {
      showError(
        err instanceof Error ? err.message : "Network error while verifying OTP."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      showError("Please enter your full name (minimum 2 characters).");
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
          phone: formattedPhone,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showError(err.error || "Unable to save operator profile.");
        return;
      }
      window.location.assign("/");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoRole = async (
    roleKey: "commander" | "logistics" | "responder"
  ) => {
    setError(null);
    setToastError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "role",
          roleKey,
          label: demoOperatorLabel.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showError(err.error || "Quick access login failed.");
        return;
      }
      window.location.assign("/");
    } finally {
      setLoading(false);
    }
  };

  const demoRoleCards: Array<{
    key: "commander" | "logistics" | "responder";
    title: string;
    clearance: string;
    desc: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      key: "commander",
      title: "Commander",
      clearance: "Administrator",
      desc: "Full crisis control, HITL approvals, scenario switches & dispatches",
      icon: <Shield className="h-4 w-4 text-cyan-300" />,
      accent: "border-cyan-500/35 hover:border-cyan-400 bg-cyan-500/10",
    },
    {
      key: "logistics",
      title: "Logistics Coordinator",
      clearance: "Logistics Manager",
      desc: "Supply allocation, route planning, warehouse & fleet dispatches",
      icon: <Truck className="h-4 w-4 text-emerald-300" />,
      accent: "border-emerald-500/35 hover:border-emerald-400 bg-emerald-500/10",
    },
    {
      key: "responder",
      title: "Field Responder",
      clearance: "Emergency Operator",
      desc: "Live hazard reporting, GPS tracking, HITL & telemetry operations",
      icon: <Zap className="h-4 w-4 text-amber-300" />,
      accent: "border-amber-500/35 hover:border-amber-400 bg-amber-500/10",
    },
  ];

  return (
    <div className="min-h-screen w-full bg-[#070B14] relative overflow-hidden flex items-center justify-center p-4">
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-indigo-500/15 blur-3xl" />

      {/* Floating Error Toast */}
      {toastError && (
        <div className="fixed top-4 right-4 z-50 max-w-sm rounded-xl border border-rose-500/50 bg-[#180E16]/95 backdrop-blur-md px-4 py-3 text-xs text-rose-200 shadow-2xl flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1">{toastError}</div>
        </div>
      )}

      <div className="w-full max-w-md space-y-4 relative z-10">
        <div className="rounded-2xl border border-slate-700/60 bg-[#0D1425]/85 backdrop-blur-xl p-6 sm:p-7 shadow-[0_20px_60px_rgba(0,0,0,0.65)] space-y-5">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-3">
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

            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-mono border shrink-0",
                !USE_DEMO_OTP && phoneEnabledLive
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : "bg-cyan-500/15 border-cyan-500/35 text-cyan-300"
              )}
            >
              {!USE_DEMO_OTP && phoneEnabledLive ? "LIVE SMS" : "DEMO OTP"}
            </span>
          </div>

          {/* Auth Mode Switcher */}
          {step === "phone" && (
            <div className="grid grid-cols-2 gap-1 bg-[#080D1A] border border-slate-800 rounded-xl p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthTab("mobile");
                  setError(null);
                }}
                className={cn(
                  "py-2 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5",
                  authTab === "mobile"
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
                  setAuthTab("demo-roles");
                  setError(null);
                }}
                className={cn(
                  "py-2 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5",
                  authTab === "demo-roles"
                    ? "bg-gradient-to-r from-cyan-500/25 to-blue-600/25 text-white border border-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                Quick Demo Role
              </button>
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

          {/* TAB 1: MOBILE NUMBER + OTP FLOW */}
          {authTab === "mobile" && step === "phone" && (
            <form onSubmit={handleContinue} className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Mobile Number Sign In
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {!USE_DEMO_OTP && phoneEnabledLive
                    ? "Receives a real 6-digit SMS code via Supabase."
                    : `Demo Fallback active — any valid mobile works with OTP ${DEMO_TEST_OTP}.`}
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
                    <Loader2 className="h-4 w-4 animate-spin" /> Sending OTP...
                  </>
                ) : (
                  "Continue"
                )}
              </button>
            </form>
          )}

          {/* TAB 2: QUICK DEMO ROLE ACCESS */}
          {authTab === "demo-roles" && step === "phone" && (
            <div className="space-y-3.5">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Demo / Quick Access by Role
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Instant one-click access for local testing and live demonstrations.
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                  Operator Name or Email (Optional)
                </label>
                <input
                  type="text"
                  value={demoOperatorLabel}
                  onChange={(e) => setDemoOperatorLabel(e.target.value)}
                  placeholder="e.g., Tharun or ops@rescuenet.local"
                  className="w-full bg-[#080D1A] border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-2">
                {demoRoleCards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickDemoRole(card.key)}
                    className={cn(
                      "w-full text-left rounded-xl border p-3 transition flex items-start gap-3",
                      card.accent
                    )}
                  >
                    <div className="p-2 rounded-lg bg-[#080D1A]/80 border border-slate-700/60 shrink-0 mt-0.5">
                      {card.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          {card.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-300">
                          {card.clearance}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300/85 mt-0.5 leading-snug">
                        {card.desc}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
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
                  {(USE_DEMO_OTP || demoOtpFallback) && (
                    <span className="ml-2 text-cyan-300 font-mono">
                      (Test OTP: {DEMO_TEST_OTP})
                    </span>
                  )}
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
                  <b className="text-slate-200">Viewer</b> clearance.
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
