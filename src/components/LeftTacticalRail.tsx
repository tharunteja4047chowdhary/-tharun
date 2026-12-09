"use client";

import React from "react";
import { AlertTriangle, MapPin, Navigation, PackageCheck, Truck } from "lucide-react";
import { CommandCenterSnapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

interface LeftTacticalRailProps {
  snapshot: CommandCenterSnapshot;
  selectedVehicleId: string | null;
  onFocusCoord: (lat: number, lng: number) => void;
  onSelectVehicle: (id: string) => void;
}

export function LeftTacticalRail({
  snapshot,
  selectedVehicleId,
  onFocusCoord,
  onSelectVehicle,
}: LeftTacticalRailProps) {
  const sortedZones = [...snapshot.reliefZones].sort((a, b) => {
    const rank = (u: string) =>
      u === "CRITICAL" ? 4 : u === "HIGH" ? 3 : u === "MODERATE" ? 2 : 1;
    return rank(b.urgency) - rank(a.urgency) || a.timeToDepletionMin - b.timeToDepletionMin;
  });

  const activeVehicles = snapshot.vehicles.filter((v) => v.status !== "IDLE");

  return (
    <aside className="flex flex-col gap-3 h-full overflow-y-auto pr-0.5">
      {/* Relief Zones Priority Queue */}
      <div className="rounded-xl border border-slate-800 bg-[#0F1623]/90 p-3">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-rose-400" />
            Relief Zones ({sortedZones.length})
          </h2>
          <span className="text-[10px] font-mono text-slate-400">Click to focus</span>
        </div>

        <div className="space-y-1.5 max-h-[250px] overflow-y-auto pr-1">
          {sortedZones.map((z) => {
            const need =
              z.waterNeed + z.medicalNeed + z.foodNeed + z.shelterNeed + z.fuelNeed;
            const del =
              z.waterDelivered +
              z.medicalDelivered +
              z.foodDelivered +
              z.shelterDelivered +
              z.fuelDelivered;
            const pct = need > 0 ? Math.min(100, Math.round((del / need) * 100)) : 100;

            const badge =
              z.urgency === "CRITICAL"
                ? "bg-rose-500/15 text-rose-400 border-rose-500/35"
                : z.urgency === "HIGH"
                ? "bg-amber-500/15 text-amber-400 border-amber-500/35"
                : z.urgency === "MODERATE"
                ? "bg-cyan-500/15 text-cyan-400 border-cyan-500/35"
                : "bg-emerald-500/15 text-emerald-400 border-emerald-500/35";

            return (
              <button
                key={z.id}
                onClick={() => onFocusCoord(z.lat, z.lng)}
                className="w-full text-left rounded-lg border border-slate-800/80 hover:border-slate-600 bg-[#090D16]/70 px-2.5 py-2 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 truncate">
                    {z.code} · {z.name.split("—")[0].trim()}
                  </span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border shrink-0",
                      badge
                    )}
                  >
                    {z.urgency}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mt-1">
                  <span>TTD: {z.timeToDepletionMin}m</span>
                  <span>
                    Med deficit: {Math.max(0, z.medicalNeed - z.medicalDelivered)}
                  </span>
                  <span className="text-slate-200">{pct}%</span>
                </div>
                <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mt-1">
                  <div
                    className={cn(
                      "h-full transition-all duration-300",
                      z.urgency === "CRITICAL"
                        ? "bg-rose-500"
                        : z.urgency === "HIGH"
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Fleet Convoys */}
      <div className="rounded-xl border border-slate-800 bg-[#0F1623]/90 p-3 flex-1 min-h-[200px] flex flex-col">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
            <Truck className="h-3.5 w-3.5 text-cyan-400" />
            Active Convoys ({activeVehicles.length})
          </h2>
          <span className="text-[10px] font-mono text-emerald-400">
            {snapshot.vehicles.filter((v) => v.status === "IDLE").length} standby
          </span>
        </div>

        <div className="space-y-1.5 overflow-y-auto pr-1 flex-1">
          {activeVehicles.map((v) => {
            const selected = v.id === selectedVehicleId;
            return (
              <button
                key={v.id}
                onClick={() => {
                  onSelectVehicle(v.id);
                  onFocusCoord(v.lat, v.lng);
                }}
                className={cn(
                  "w-full text-left rounded-lg border px-2.5 py-2 transition",
                  selected
                    ? "border-cyan-500/60 bg-cyan-500/10"
                    : "border-slate-800/80 hover:border-slate-600 bg-[#090D16]/70"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-white flex items-center gap-1.5">
                    <Navigation className="h-3 w-3 text-cyan-400" />
                    {v.callsign}
                    {v.rerouteCount > 0 && (
                      <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        REROUTED x{v.rerouteCount}
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border",
                      v.status === "DISABLED"
                        ? "bg-rose-500/15 text-rose-400 border-rose-500/35"
                        : v.status === "REROUTING"
                        ? "bg-amber-500/15 text-amber-400 border-amber-500/35"
                        : v.status === "DELIVERED"
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/35"
                        : "bg-cyan-500/15 text-cyan-300 border-cyan-500/35"
                    )}
                  >
                    {v.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 truncate mt-1">
                  {v.cargoSummary}
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mt-1">
                  <span>{v.type.replace(/_/g, " ")}</span>
                  <span>
                    {v.etaMinutes > 0 ? `ETA ${v.etaMinutes}m` : "On station"} · Fuel{" "}
                    {v.fuelPct}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Hazards Compact Summary */}
      <div className="rounded-xl border border-rose-500/25 bg-[#0F1623]/90 p-3">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
            Active Hazard Zones ({snapshot.hazards.length})
          </h2>
          <PackageCheck className="h-3.5 w-3.5 text-emerald-400" />
        </div>
        <div className="space-y-1 max-h-[120px] overflow-y-auto">
          {snapshot.hazards.map((h) => (
            <button
              key={h.id}
              onClick={() => onFocusCoord(h.centerLat, h.centerLng)}
              className="w-full text-left flex items-center justify-between gap-2 rounded bg-[#090D16]/75 hover:bg-slate-800/70 px-2 py-1 text-[11px] font-mono transition"
            >
              <span className="text-slate-200 truncate">{h.name}</span>
              <span
                className={cn(
                  "text-[9px] font-bold px-1 rounded shrink-0",
                  h.severity === "CRITICAL"
                    ? "text-rose-400 bg-rose-500/15"
                    : "text-amber-400 bg-amber-500/15"
                )}
              >
                {h.severity}
              </span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
