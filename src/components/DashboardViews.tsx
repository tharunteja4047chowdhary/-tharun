"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Bell,
  Bot,
  BrainCircuit,
  CheckCircle2,
  Compass,
  Cpu,
  Flame,
  MapPin,
  Send,
  ShieldAlert,
  Sparkles,
  Truck,
  Warehouse,
  Waves,
  XCircle,
} from "lucide-react";
import { IntelligenceRecommendation } from "@/app/api/intelligence/route";
import { CommandCenterSnapshot, ResourceType } from "@/lib/types";
import { cn, formatTimeShort } from "@/lib/utils";

export function MissionPlannerView({
  snapshot,
  busyAction,
  onSwitchScenario,
  onInjectChaos,
  onAuthorizeDispatch,
}: {
  snapshot: CommandCenterSnapshot;
  busyAction: string | null;
  onSwitchScenario: (key: string) => void;
  onInjectChaos: (type: string) => void;
  onAuthorizeDispatch: (params: {
    supplierId: string;
    reliefZoneId: string;
    resourceType: ResourceType;
    quantity: number;
  }) => Promise<unknown>;
}) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiBriefing, setAiBriefing] = useState<{
    generatedAt: string;
    aiPowered: boolean;
    situationSummary: string;
    recommendations: IntelligenceRecommendation[];
  } | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const generateIntelligence = async () => {
    setAiLoading(true);
    try {
      const res = await fetch("/api/intelligence", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setAiBriefing(data);
        setDismissedIds([]);
      }
    } finally {
      setAiLoading(false);
    }
  };
  const chaosTriggers = [
    {
      id: "FLASH_FLOOD_HWY9",
      title: "Trigger Flash Flood on Highway 9",
      desc: "Drops a 1.85m CRITICAL flood polygon across Highway 9, triggering Sentinel -> Pathfinder A* detour on TRK-04.",
      icon: Waves,
      tone: "border-cyan-500/35 bg-cyan-500/10 text-cyan-300",
    },
    {
      id: "SPIKE_MEDICAL_ZONE_C",
      title: "Spike Medical Demand at Zone C",
      desc: "Injects +140 trauma kit emergency demand at Zone C (16m TTD) and opens a Commander HITL decision card.",
      icon: Flame,
      tone: "border-rose-500/35 bg-rose-500/10 text-rose-300",
    },
    {
      id: "VEHICLE_BREAKDOWN",
      title: "Simulate Vehicle Breakdown",
      desc: "Disables an active en-route convoy and prompts Fleet & Scout to dispatch a standby replacement unit.",
      icon: Truck,
      tone: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    },
    {
      id: "BRIDGE_CLOSURE",
      title: "Collapse Sector 4 Bridge",
      desc: "Marks Sector 4 Bridge structurally collapsed, rerouting all affected surface and boat corridors.",
      icon: AlertTriangle,
      tone: "border-red-500/35 bg-red-500/10 text-red-300",
    },
  ];

  return (
    <div className="h-full overflow-y-auto space-y-4 pr-1">
      {/* AI Emergency Intelligence Analyzer */}
      <div className="rounded-xl border border-indigo-500/35 bg-[#111828] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-cyan-400" />
              AI Emergency Intelligence & Decision Support
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Analyzes severity, fleet availability, supply stocks, camp capacity, and hazard risk. All dispatches require authorized human approval.
            </p>
          </div>
          <button
            onClick={generateIntelligence}
            disabled={aiLoading}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiLoading ? "Analyzing Network..." : "Generate AI Briefing"}
          </button>
        </div>

        {aiBriefing && (
          <div className="space-y-3 pt-1">
            <div className="rounded-lg border border-cyan-500/30 bg-[#0D1322] p-3">
              <div className="flex items-center justify-between text-[10px] font-mono text-cyan-300 mb-1">
                <span>
                  SITUATION SUMMARY ({aiBriefing.aiPowered ? "GEMINI AI" : "HEURISTIC ENGINE"})
                </span>
                <span>{formatTimeShort(aiBriefing.generatedAt)}</span>
              </div>
              <p className="text-xs text-slate-100 leading-relaxed">
                {aiBriefing.situationSummary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {aiBriefing.recommendations
                .filter((r) => !dismissedIds.includes(r.id))
                .map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-slate-800 bg-[#0D1322] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-indigo-300">
                        {rec.category}
                      </span>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-mono font-bold",
                          rec.severity === "CRITICAL"
                            ? "bg-rose-500/20 text-rose-300"
                            : rec.severity === "HIGH"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-cyan-500/20 text-cyan-300"
                        )}
                      >
                        {rec.severity}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-white">{rec.title}</div>
                    <p className="text-xs text-slate-200">{rec.recommendation}</p>
                    <p className="text-[11px] text-slate-400 border-t border-slate-800/80 pt-1.5">
                      <b className="text-slate-300">Reason:</b> {rec.reason}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      {rec.actionPayload && (
                        <button
                          onClick={async () => {
                            await onAuthorizeDispatch(rec.actionPayload!);
                            setDismissedIds((prev) => [...prev, rec.id]);
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold"
                        >
                          <Send className="h-3 w-3" /> Authorize & Dispatch
                        </button>
                      )}
                      <button
                        onClick={() => setDismissedIds((prev) => [...prev, rec.id])}
                        className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px]"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111828] p-4">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Compass className="h-4 w-4 text-indigo-400" />
          Active Incident Scenario Profile
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
          {[
            {
              key: "coastal-cyclone",
              title: "Scenario 1: Coastal Cyclone & Flash Flooding",
              sub: "Storm surges on coastal arteries & low-lying bridges; high demand for water, rescue boats, and trauma drops.",
            },
            {
              key: "urban-earthquake",
              title: "Scenario 2: Urban Earthquake & Bridge Collapse",
              sub: "Fault rupture & structural bridge failures requiring aerial medical drone drops and ridgeway detours.",
            },
          ].map((sc) => {
            const active = snapshot.simulation.scenarioKey === sc.key;
            return (
              <button
                key={sc.key}
                disabled={busyAction !== null}
                onClick={() => onSwitchScenario(sc.key)}
                className={cn(
                  "text-left rounded-xl border p-4 transition",
                  active
                    ? "border-indigo-500 bg-indigo-500/15"
                    : "border-slate-800 bg-[#0D1322] hover:border-slate-600"
                )}
              >
                <div className="text-sm font-semibold text-white">{sc.title}</div>
                <p className="text-xs text-slate-400 mt-1">{sc.sub}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111828] p-4">
        <h2 className="text-sm font-semibold text-white mb-3">
          Live Crisis & Chaos Simulation Triggers
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {chaosTriggers.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.id}
                disabled={busyAction === "chaos"}
                onClick={() => onInjectChaos(c.id)}
                className="text-left rounded-xl border border-slate-800 hover:border-slate-600 bg-[#0D1322] p-4 flex items-start gap-3 transition"
              >
                <div className={cn("p-2.5 rounded-lg border shrink-0", c.tone)}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">{c.title}</div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {c.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function EmergenciesView({
  snapshot,
  onFocusOnMap,
}: {
  snapshot: CommandCenterSnapshot;
  onFocusOnMap: (lat: number, lng: number) => void;
}) {
  return (
    <div className="h-full overflow-y-auto grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 pr-1 content-start">
      {snapshot.hazards.map((h) => (
        <div
          key={h.id}
          className="rounded-xl border border-slate-800 bg-[#111828] p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-rose-400">
              {h.code} · {h.type}
            </span>
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-mono font-bold",
                h.severity === "CRITICAL"
                  ? "bg-rose-500/20 text-rose-300"
                  : "bg-amber-500/20 text-amber-300"
              )}
            >
              {h.severity}
            </span>
          </div>
          <div className="text-sm font-semibold text-white">{h.name}</div>
          <div className="text-xs font-mono text-slate-400 space-y-1">
            <div>
              Coords: {h.centerLat.toFixed(4)}, {h.centerLng.toFixed(4)}
            </div>
            <div>
              Radius: {h.radiusMeters}m
              {h.waterDepthM > 0 ? ` · Flood Depth: ${h.waterDepthM}m` : ""}
            </div>
          </div>
          <button
            onClick={() => onFocusOnMap(h.centerLat, h.centerLng)}
            className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-500/25 border border-slate-700 text-xs font-medium text-slate-200 transition"
          >
            Inspect on Regional Map
          </button>
        </div>
      ))}
    </div>
  );
}

export function SuppliersView({ snapshot }: { snapshot: CommandCenterSnapshot }) {
  return (
    <div className="h-full overflow-y-auto rounded-xl border border-slate-800 bg-[#111828]">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
        <Warehouse className="h-4 w-4 text-blue-400" />
        <h2 className="text-sm font-semibold text-white">
          Regional Logistics Suppliers & Supply Hubs
        </h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-[#0D1322] text-[10px] font-mono uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-4 py-3">Hub</th>
              <th className="px-3 py-3">Type</th>
              <th className="px-3 py-3">Water (L)</th>
              <th className="px-3 py-3">Medical</th>
              <th className="px-3 py-3">Food</th>
              <th className="px-3 py-3">Shelter</th>
              <th className="px-3 py-3">Fuel (L)</th>
              <th className="px-3 py-3">Lead</th>
              <th className="px-3 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono">
            {snapshot.suppliers.map((s) => (
              <tr key={s.id} className="hover:bg-slate-800/35">
                <td className="px-4 py-3 font-sans font-semibold text-white">
                  <span className="font-mono text-blue-400 mr-1.5">{s.code}</span>
                  {s.name}
                </td>
                <td className="px-3 py-3 text-slate-400">{s.type}</td>
                <td className="px-3 py-3 text-cyan-300">{s.waterStock.toLocaleString()}</td>
                <td className="px-3 py-3 text-rose-300">{s.medicalStock}</td>
                <td className="px-3 py-3 text-emerald-300">{s.foodStock.toLocaleString()}</td>
                <td className="px-3 py-3 text-amber-300">{s.shelterStock}</td>
                <td className="px-3 py-3 text-slate-300">{s.fuelStock.toLocaleString()}</td>
                <td className="px-3 py-3 text-slate-300">{s.leadTimeMin}m</td>
                <td className="px-3 py-3">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px]",
                      s.status === "OPERATIONAL"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    )}
                  >
                    {s.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ReliefRequestsView({
  snapshot,
  busyAction,
  onHitlDecision,
}: {
  snapshot: CommandCenterSnapshot;
  busyAction: string | null;
  onHitlDecision: (orderId: string, decision: "APPROVE" | "OVERRIDE") => void;
}) {
  const pendingHitl = snapshot.dispatches.filter((d) => d.status === "PENDING_HITL");

  return (
    <div className="h-full overflow-y-auto space-y-4 pr-1">
      {pendingHitl.length > 0 && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-4 space-y-3">
          <div className="text-xs font-mono font-bold uppercase text-rose-300 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-400 animate-pulse" />
            Human-in-the-Loop Escalations ({pendingHitl.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingHitl.map((order) => (
              <div
                key={order.id}
                className="rounded-xl border border-rose-500/40 bg-[#0D1322] p-3.5 space-y-2.5"
              >
                <div className="flex justify-between text-xs font-mono">
                  <span className="font-bold text-white">
                    {order.orderCode} · {order.quantity} {order.resourceType}
                  </span>
                  <span className="text-amber-300">Priority {order.priorityScore}</span>
                </div>
                <div className="text-xs text-slate-300">
                  {order.supplierName} → <b className="text-white">{order.reliefZoneName}</b>
                </div>
                {order.hitlReason && (
                  <p className="text-xs text-rose-300/90">{order.hitlReason}</p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={busyAction === "hitl"}
                    onClick={() => onHitlDecision(order.id, "APPROVE")}
                    className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve AI Plan
                  </button>
                  <button
                    disabled={busyAction === "hitl"}
                    onClick={() => onHitlDecision(order.id, "OVERRIDE")}
                    className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-semibold"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Override Priority
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {snapshot.reliefZones.map((z) => {
          const need =
            z.waterNeed + z.medicalNeed + z.foodNeed + z.shelterNeed + z.fuelNeed;
          const del =
            z.waterDelivered +
            z.medicalDelivered +
            z.foodDelivered +
            z.shelterDelivered +
            z.fuelDelivered;
          const pct = need > 0 ? Math.min(100, Math.round((del / need) * 100)) : 100;
          return (
            <div
              key={z.id}
              className="rounded-xl border border-slate-800 bg-[#111828] p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-amber-300 flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {z.code}
                </span>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-mono font-bold",
                    z.urgency === "CRITICAL"
                      ? "bg-rose-500/20 text-rose-300"
                      : z.urgency === "HIGH"
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-emerald-500/20 text-emerald-300"
                  )}
                >
                  {z.urgency} · TTD {z.timeToDepletionMin}m
                </span>
              </div>
              <div className="text-sm font-semibold text-white">{z.name}</div>
              <div className="text-xs text-slate-400">
                Pop: {z.population} ({z.vulnerableCount} vulnerable)
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-cyan-400" style={{ width: `${pct}%` }} />
              </div>
              <div className="text-[11px] font-mono text-slate-300 flex justify-between">
                <span>Fulfilled: {pct}%</span>
                <span>Med Deficit: {Math.max(0, z.medicalNeed - z.medicalDelivered)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function NotificationsView({
  snapshot,
}: {
  snapshot: CommandCenterSnapshot;
}) {
  const [sevFilter, setSevFilter] = useState<
    "ALL" | "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  >("ALL");

  const mapSeverity = (
    sev: string
  ): "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" => {
    if (sev === "CRITICAL") return "CRITICAL";
    if (sev === "WARN") return "HIGH";
    if (sev === "SUCCESS") return "LOW";
    return "MEDIUM";
  };

  const filtered = snapshot.logs.filter((l) => {
    if (sevFilter === "ALL") return true;
    return mapSeverity(l.severity) === sevFilter;
  });

  return (
    <div className="h-full overflow-y-auto rounded-xl border border-slate-800 bg-[#111828] p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Bell className="h-4 w-4 text-rose-400" />
          Real-Time Alert & Notification Centre
        </h2>
        <div className="flex items-center gap-1.5">
          {(["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((lvl) => (
            <button
              key={lvl}
              onClick={() => setSevFilter(lvl)}
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-mono border transition",
                sevFilter === lvl
                  ? "bg-indigo-500/25 border-indigo-400/50 text-white"
                  : "bg-[#0D1322] border-slate-800 text-slate-400 hover:text-slate-200"
              )}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>
      {filtered.map((log) => {
        const mapped = mapSeverity(log.severity);
        const pillClass =
          mapped === "CRITICAL"
            ? "bg-rose-500/20 text-rose-300"
            : mapped === "HIGH"
            ? "bg-amber-500/20 text-amber-300"
            : mapped === "MEDIUM"
            ? "bg-cyan-500/20 text-cyan-300"
            : "bg-emerald-500/20 text-emerald-300";

        return (
          <div
            key={log.id}
            className="rounded-lg border border-slate-800/80 bg-[#0D1322] p-3 flex items-start justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono">
                <Bot className="h-3.5 w-3.5 text-cyan-400" />
                <span className="text-cyan-300 font-semibold">
                  {log.fromAgent} → {log.toAgent}
                </span>
                <span className={cn("px-1.5 py-0.5 rounded text-[9px] font-bold", pillClass)}>
                  {mapped}
                </span>
                {log.aiPowered ? (
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-cyan-300">
                    <Sparkles className="h-2.5 w-2.5" /> AI
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                    <Cpu className="h-2.5 w-2.5" /> SM
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-100">{log.message}</p>
              {log.reasoning && (
                <p className="text-[11px] text-slate-400">{log.reasoning}</p>
              )}
            </div>
            <span className="text-[11px] font-mono text-slate-500 shrink-0">
              {formatTimeShort(log.createdAt)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
