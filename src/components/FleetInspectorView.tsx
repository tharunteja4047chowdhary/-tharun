"use client";

import React from "react";
import { Fuel, GitBranch, Navigation, Route, Truck } from "lucide-react";
import { CommandCenterSnapshot } from "@/lib/types";
import { cn, formatTimeShort } from "@/lib/utils";

interface FleetInspectorViewProps {
  snapshot: CommandCenterSnapshot;
  selectedVehicleId: string | null;
  onSelectVehicle: (id: string) => void;
}

export function FleetInspectorView({
  snapshot,
  selectedVehicleId,
  onSelectVehicle,
}: FleetInspectorViewProps) {
  const selected =
    snapshot.vehicles.find((v) => v.id === selectedVehicleId) ??
    snapshot.vehicles[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full overflow-hidden">
      {/* Left: Fleet Roster Table */}
      <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0F1623]/95 flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-800 bg-[#0B111E] flex items-center justify-between">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
            <Truck className="h-4 w-4 text-cyan-400" /> Tactical Fleet & Telemetry Roster
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            Select vehicle to inspect route waypoints
          </span>
        </div>

        <div className="overflow-auto flex-1">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#090D16] text-[10px] font-mono uppercase text-slate-400 border-b border-slate-800 sticky top-0">
              <tr>
                <th className="px-3 py-2.5">Unit</th>
                <th className="px-3 py-2.5">Platform</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Cargo Manifest</th>
                <th className="px-3 py-2.5">Fuel</th>
                <th className="px-3 py-2.5">ETA</th>
                <th className="px-3 py-2.5">Reroutes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {snapshot.vehicles.map((v) => {
                const isSelected = selected?.id === v.id;
                return (
                  <tr
                    key={v.id}
                    onClick={() => onSelectVehicle(v.id)}
                    className={cn(
                      "cursor-pointer transition",
                      isSelected ? "bg-cyan-500/12" : "hover:bg-slate-800/40"
                    )}
                  >
                    <td className="px-3 py-2.5 font-bold text-white">
                      {v.callsign}
                      <div className="text-[10px] font-normal text-slate-400 font-sans">
                        {v.driverName}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-300">
                      {v.type.replace(/_/g, " ")}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded text-[10px] border",
                          v.status === "DISABLED"
                            ? "bg-rose-500/15 text-rose-400 border-rose-500/35"
                            : v.status === "REROUTING"
                            ? "bg-amber-500/15 text-amber-400 border-amber-500/35"
                            : v.status === "EN_ROUTE"
                            ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/35"
                            : v.status === "DELIVERED"
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/35"
                            : "bg-slate-800 text-slate-400 border-slate-700"
                        )}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-sans text-slate-200 max-w-[180px] truncate">
                      {v.cargoSummary}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <div className="w-12 h-1.5 bg-slate-800 rounded overflow-hidden">
                          <div
                            className={cn(
                              "h-full",
                              v.fuelPct > 40 ? "bg-emerald-400" : "bg-amber-400"
                            )}
                            style={{ width: `${v.fuelPct}%` }}
                          />
                        </div>
                        <span className="text-[10px]">{v.fuelPct}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-cyan-300">
                      {v.etaMinutes > 0 ? `${v.etaMinutes}m` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-amber-300">{v.rerouteCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: Selected Vehicle Deep Inspector */}
      <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0F1623]/95 flex flex-col overflow-hidden">
        {selected ? (
          <>
            <div className="px-4 py-3 border-b border-slate-800 bg-[#0B111E] flex items-center justify-between">
              <div>
                <div className="text-sm font-mono font-bold text-white flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-cyan-400" />
                  {selected.callsign} · {selected.name}
                </div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                  GPS: {selected.lat.toFixed(5)}, {selected.lng.toFixed(5)} · Speed{" "}
                  {selected.speedKmh} km/h
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-mono text-emerald-300">
                <Fuel className="h-3.5 w-3.5" /> {selected.fuelPct}%
              </div>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              <div className="rounded-lg border border-slate-800 bg-[#090D16] p-3">
                <div className="text-[10px] font-mono uppercase text-slate-400">
                  Cargo Manifest & Assignment
                </div>
                <div className="text-xs font-semibold text-slate-100 mt-1">
                  {selected.cargoSummary}
                </div>
                <div className="text-[11px] text-slate-400 font-mono mt-1">
                  Capacity: {selected.capacityUnits} units · Operator: {selected.driverName}
                </div>
              </div>

              {/* Active Waypoints */}
              <div>
                <div className="text-[10px] font-mono uppercase text-cyan-400 mb-2 flex items-center gap-1.5">
                  <Route className="h-3.5 w-3.5" /> Active Safe Waypoints (
                  {selected.route.length})
                </div>
                {selected.route.length > 0 ? (
                  <div className="space-y-1.5 font-mono text-[11px]">
                    {selected.route.map((wp, idx) => {
                      const passed = idx <= selected.waypointIndex;
                      return (
                        <div
                          key={idx}
                          className={cn(
                            "flex items-center justify-between rounded border px-2.5 py-1.5",
                            passed
                              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                              : "border-slate-800 bg-[#090D16] text-slate-300"
                          )}
                        >
                          <span>
                            #{idx + 1} · {wp.label ?? wp.nodeId ?? "Corridor Node"}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {wp.lat.toFixed(4)}, {wp.lng.toFixed(4)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic">
                    Vehicle on standby — no active route locked.
                  </div>
                )}
              </div>

              {/* Reroute History */}
              <div>
                <div className="text-[10px] font-mono uppercase text-amber-400 mb-2 flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5" /> Autonomous Reroute History (
                  {selected.rerouteHistory.length})
                </div>
                {selected.rerouteHistory.length > 0 ? (
                  <div className="space-y-2">
                    {selected.rerouteHistory.map((r, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-[11px] font-mono"
                      >
                        <div className="flex justify-between text-amber-300 font-bold">
                          <span>{r.hazardName}</span>
                          <span>+{r.etaDeltaMin}m ETA delta</span>
                        </div>
                        <div className="text-slate-300 font-sans mt-1">{r.reason}</div>
                        <div className="text-[10px] text-slate-500 mt-1">
                          {formatTimeShort(r.timestamp)} · Path {r.oldWaypointsCount} →{" "}
                          {r.newWaypointsCount} waypoints
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic">
                    No hazard detours required on current mission.
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
