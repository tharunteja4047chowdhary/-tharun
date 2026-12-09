"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Crosshair, Siren } from "lucide-react";

export default function CitizenSosPage() {
  const [reporterName, setReporterName] = useState("");
  const [phone, setPhone] = useState("+91");
  const [emergencyType, setEmergencyType] = useState("FLOOD_RESCUE");
  const [description, setDescription] = useState("");
  const [lat, setLat] = useState("13.0827");
  const [lng, setLng] = useState("80.2707");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const captureGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setLat(pos.coords.latitude.toFixed(5));
      setLng(pos.coords.longitude.toFixed(5));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/sos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reporterName,
          phone,
          emergencyType,
          description,
          lat: Number(lat),
          lng: Number(lng),
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to send SOS alert.");
        return;
      }
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-rose-500/35 bg-[#0D1425]/90 backdrop-blur-xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center">
              <Siren className="h-5 w-5 text-rose-400" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">
                PUBLIC CITIZEN SOS PORTAL
              </h1>
              <p className="text-xs text-slate-400">
                Direct emergency beacon to Operations Centre
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Operator Login
          </Link>
        </div>

        {submitted ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
            <div className="text-sm font-semibold text-white">
              SOS Beacon Transmitted to Command Swarm
            </div>
            <p className="text-xs text-slate-300">
              Your coordinates ({lat}, {lng}) and emergency details have been logged for immediate operator triage.
            </p>
            <button
              onClick={() => {
                setSubmitted(false);
                setDescription("");
              }}
              className="mt-2 px-4 py-1.5 rounded-lg bg-slate-800 text-xs text-white"
            >
              Submit Another SOS
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  className="w-full bg-[#080D1A] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                  Contact Phone
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full bg-[#080D1A] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                Emergency Category
              </label>
              <select
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value)}
                className="w-full bg-[#080D1A] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="FLOOD_RESCUE">Flood Trapped / Evacuation</option>
                <option value="MEDICAL_TRAUMA">Medical Trauma / Ambulance</option>
                <option value="FOOD_WATER_SHORTAGE">Critical Water & Food Shortage</option>
                <option value="ROAD_COLLAPSE">Road / Bridge Collapse</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-mono uppercase text-slate-400">
                  GPS Coordinates
                </label>
                <button
                  type="button"
                  onClick={captureGps}
                  className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
                >
                  <Crosshair className="h-3 w-3" /> Detect My GPS
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="bg-[#080D1A] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                />
                <input
                  type="text"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="bg-[#080D1A] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                Situation Details
              </label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe people stranded, medical needs, or access blockages..."
                className="w-full bg-[#080D1A] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-600 hover:from-rose-400 hover:to-amber-500 text-xs font-semibold text-white"
            >
              {submitting ? "Transmitting SOS..." : "Send Emergency SOS"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
