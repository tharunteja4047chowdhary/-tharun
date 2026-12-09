"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  MapPin,
  Navigation,
  ShieldAlert,
  Sparkles,
  Terminal,
  Truck,
  XCircle,
} from "lucide-react";
import { CommandCenterSnapshot } from "@/lib/types";
import { cn, formatTimeShort } from "@/lib/utils";

interface AgentStreamPanelProps {
  snapshot: CommandCenterSnapshot;
  busyAction: string | null;
  selectedVehicleId: string | null;
  onHitlDecision: (orderId: string, decision: "APPROVE" | "OVERRIDE") => void;
  onFocusCoord: (lat: number, lng: number) => void;
  onSelectVehicle: (id: string) => void;
}

const AGENTS = ["ALL", "SENTINEL", "SCOUT", "PATHFINDER", "FLEET", "COMMANDER"] as const;

function agentColor(agent: string): string {
  switch (agent) {
    case "SENTINEL":
      return "text-rose-400";
    case "SCOUT":
      return "text-blue-400";
    case "PATHFINDER":
      return "text-cyan-400";
    case "FLEET":
      return "text-amber-400";
    case "COMMANDER":
      return "text-emerald-400";
    default:
      return "text-purple-400";
  }
}

export function AgentStreamPanel({
  snapshot,
  busyAction,
  selectedVehicleId,
  onHitlDecision,
  onFocusCoord,
  onSelectVehicle,
}: AgentStreamPanelProps) {
  const [dockTab, setDockTab] = useState<"feed" | "assets">("feed");
  const [agentFilter, setAgentFilter] = useState<string>("ALL");

  const pendingHitl = useMemo(
    () => snapshot.dispatches.filter((d) => d.status === "PENDING_HITL"),
    [snapshot.dispatches]
  );

  const filteredLogs = useMemo(() => {
    return snapshot.logs.filter((log) => {
      if (
        agentFilter !== "ALL" &&
        log.fromAgent !== agentFilter &&
        log.toAgent !== agentFilter
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.logs, agentFilter]);

  const sortedZones = useMemo(() => {
    const rank = (u: string) =>
      u === "CRITICAL" ? 4 : u === "HIGH" ? 3 : u === "MODERATE" ? 2 : 1;
    return [...snapshot.reliefZones].sort(
      (a, b) => rank(b.urgency) - rank(a.urgency) || a.timeToDepletionMin - b.timeToDepletionMin
    );
  }, [snapshot.reliefZones]);

  const activeVehicles = useMemo(
    () => snapshot.vehicles.filter((v) => v.status !== "IDLE"),
    [snapshot.vehicles]
  );

  return (
    <aside className="flex flex-col h-full rounded-xl border border-slate-800/80 bg-[#0D1320] overflow-hidden">
      {/* Dock Switcher Header */}
      <div className="px-3 pt-2.5 pb-2 border-b border-slate-800/80 bg-[#0B111E] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center bg-[#090D16] border border-slate-800 rounded-lg p-0.5 flex-1">
            <button
              onClick={() => setDockTab("feed")}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition",
                dockTab === "feed"
                  ? "bg-slate-800 text-cyan-300"
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <Terminal className="h-3.5 w-3.5" />
              AI Stream ({filteredLogs.length})
            </button>
            <button
              onClick={() => setDockTab("assets")}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition",
                dockTab === "assets"
                  ? "bg-slate-800 text-cyan-300"
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <MapPin className="h-3.5 w-3.5" />
              Zones & Fleet ({activeVehicles.length})
            </button>
          </div>
        </div>

        {/* Agent Filter Pills (only when on AI Stream tab) */}
        {dockTab === "feed" && (
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {AGENTS.map((a) => (
              <button
                key={a}
                onClick={() => setAgentFilter(a)}
                className={cn(
                  "px-2 py-0.5 rounded-full text-[10px] font-mono whitespace-nowrap transition",
                  agentFilter === a
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                )}
              >
                {a}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Pinned Human-in-the-Loop (HITL) Decision Cards */}
      {pendingHitl.length > 0 && (
        <div className="p-3 bg-rose-950/25 border-b border-rose-500/40 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400 animate-pulse" />
            Operator Decision Required
          </div>
          {pendingHitl.map((order) => (
            <div
              key={order.id}
              className="rounded-lg border border-rose-500/40 bg-[#090D16]/95 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-bold text-white">
                  {order.orderCode} · {order.quantity} {order.resourceType}
                </span>
                <span className="text-[10px] text-amber-300">
                  Score {order.priorityScore}
                </span>
              </div>
              <div className="text-xs text-slate-300">
                {order.supplierName} → <b className="text-white">{order.reliefZoneName}</b>
              </div>
              {order.hitlReason && (
                <p className="text-[11px] text-rose-300/90 leading-snug">
                  {order.hitlReason}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  disabled={busyAction === "hitl"}
                  onClick={() => onHitlDecision(order.id, "APPROVE")}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold transition"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  disabled={busyAction === "hitl"}
                  onClick={() => onHitlDecision(order.id, "OVERRIDE")}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-semibold transition"
                >
                  <XCircle className="h-3.5 w-3.5" /> Override
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab Body */}
      {dockTab === "feed" ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {filteredLogs.map((log) => {
            const leftBar =
              log.severity === "CRITICAL"
                ? "border-l-rose-500"
                : log.severity === "WARN"
                ? "border-l-amber-500"
                : log.severity === "SUCCESS"
                ? "border-l-emerald-500"
                : "border-l-cyan-500";

            return (
              <div
                key={log.id}
                className={cn(
                  "rounded-lg bg-[#090D16]/80 border border-slate-800/70 border-l-2 p-2.5 transition",
                  leftBar
                )}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <div className="flex items-center gap-1 font-semibold">
                    <Bot className={cn("h-3 w-3", agentColor(log.fromAgent))} />
                    <span className={agentColor(log.fromAgent)}>{log.fromAgent}</span>
                    <span className="text-slate-600">→</span>
                    <span className={agentColor(log.toAgent)}>{log.toAgent}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-500">
                    {log.aiPowered ? (
                      <span className="inline-flex items-center gap-0.5 text-cyan-400">
                        <Sparkles className="h-2.5 w-2.5" /> AI
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-slate-500">
                        <Cpu className="h-2.5 w-2.5" /> SM
                      </span>
                    )}
                    <span>{formatTimeShort(log.createdAt)}</span>
                  </div>
                </div>
                <p className="text-xs text-slate-100 mt-1.5 leading-relaxed">
                  {log.message}
                </p>
                {log.reasoning && (
                  <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                    {log.reasoning}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Active Convoys */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
              <span className="flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-cyan-400" /> Active Convoys
              </span>
              <span>{activeVehicles.length} moving</span>
            </div>
            <div className="space-y-1.5">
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
                        : "border-slate-800/80 hover:border-slate-700 bg-[#090D16]/75"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-semibold text-white flex items-center gap-1.5">
                        <Navigation className="h-3 w-3 text-cyan-400" />
                        {v.callsign}
                        {v.rerouteCount > 0 && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                            REROUTED
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] font-mono text-cyan-300">
                        {v.etaMinutes > 0 ? `${v.etaMinutes}m` : v.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-1">
                      {v.cargoSummary}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Relief Zones */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-rose-400" /> Relief Zones
              </span>
              <span>Click to focus</span>
            </div>
            <div className="space-y-1.5">
              {sortedZones.map((z) => {
                const need =
                  z.waterNeed + z.medicalNeed + z.foodNeed + z.shelterNeed + z.fuelNeed;
                const del =
                  z.waterDelivered +
                  z.medicalDelivered +
                  z.foodDelivered +
                  z.shelterDelivered +
                  z.fuelDelivered;
                const pct =
                  need > 0 ? Math.min(100, Math.round((del / need) * 100)) : 100;
                const pill =
                  z.urgency === "CRITICAL"
                    ? "text-rose-400 bg-rose-500/15"
                    : z.urgency === "HIGH"
                    ? "text-amber-400 bg-amber-500/15"
                    : "text-emerald-400 bg-emerald-500/15";

                return (
                  <button
                    key={z.id}
                    onClick={() => onFocusCoord(z.lat, z.lng)}
                    className="w-full text-left rounded-lg border border-slate-800/80 hover:border-slate-700 bg-[#090D16]/75 px-2.5 py-2 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-100 truncate">
                        {z.code} · {z.name.split("—")[0].trim()}
                      </span>
                      <span className={cn("px-1.5 py-0.5 rounded text-[9px] font-mono font-bold", pill)}>
                        {z.urgency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mt-1">
                      <span>TTD {z.timeToDepletionMin}m</span>
                      <span>{pct}% supplied</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Hazards */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-rose-400 mb-2">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" /> Active Hazards ({snapshot.hazards.length})
              </span>
            </div>
            <div className="space-y-1">
              {snapshot.hazards.map((h) => (
                <button
                  key={h.id}
                  onClick={() => onFocusCoord(h.centerLat, h.centerLng)}
                  className="w-full text-left flex items-center justify-between rounded-lg bg-[#090D16]/75 hover:bg-slate-800/60 border border-slate-800/70 px-2.5 py-1.5 text-xs transition"
                >
                  <span className="text-slate-200 truncate">{h.name}</span>
                  <span className="text-[10px] font-mono text-rose-400 shrink-0 ml-2">
                    {h.severity}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
