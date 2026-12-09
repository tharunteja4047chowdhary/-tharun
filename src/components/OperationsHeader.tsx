"use client";

import React, { useState } from "react";
import {
  Crosshair,
  Pause,
  Play,
  Search,
  Sparkles,
  StepForward,
  Zap,
} from "lucide-react";
import { CommandCenterSnapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

interface OperationsHeaderProps {
  snapshot: CommandCenterSnapshot;
  sseConnected: boolean;
  busyAction: string | null;
  locationError: string | null;
  onToggleRun: () => void;
  onSetSpeed: (speed: number) => void;
  onStep: () => void;
  onRunAiPlanner: () => void;
  onUseGpsLocation: () => void;
  onSearchLocation: (query: string) => void;
}

const QUICK_SECTORS = [
  { label: "Vijayawada (Flood Zone)", query: "Vijayawada, India" },
  { label: "Hyderabad (Supply Hub)", query: "Hyderabad" },
  { label: "Chennai (Cyclone Watch)", query: "Chennai" },
  { label: "Bengaluru (Aero-Med)", query: "Bengaluru" },
  { label: "San Francisco (Bayfront)", query: "San Francisco" },
];

export function OperationsHeader({
  snapshot,
  sseConnected,
  busyAction,
  locationError,
  onToggleRun,
  onSetSpeed,
  onStep,
  onRunAiPlanner,
  onUseGpsLocation,
  onSearchLocation,
}: OperationsHeaderProps) {
  const [cityInput, setCityInput] = useState("");
  const { simulation, kpis } = snapshot;

  const totalSupplierUnits = snapshot.suppliers.reduce(
    (acc, s) =>
      acc + s.waterStock + s.medicalStock + s.foodStock + s.shelterStock,
    0
  );
  const constrainedHubs = snapshot.suppliers.filter(
    (s) => s.status !== "OPERATIONAL" || s.medicalStock < 150
  ).length;
  const standbyCount = snapshot.vehicles.filter((v) => v.status === "IDLE").length;
  const pendingHitlCount = snapshot.dispatches.filter(
    (d) => d.status === "PENDING_HITL"
  ).length;
  const activePipeline = snapshot.dispatches.filter(
    (d) => d.status === "IN_TRANSIT" || d.status === "REROUTED"
  ).length;

  const kpiCards = [
    {
      title: "Emergencies",
      value: `${snapshot.hazards.length}`,
      sub: `${snapshot.hazards.filter((h) => h.severity === "CRITICAL").length} critical severity`,
    },
    {
      title: "Supplies",
      value: totalSupplierUnits.toLocaleString(),
      sub: `${constrainedHubs} hubs constrained`,
    },
    {
      title: "Vehicles",
      value: `${kpis.activeFleetInTransit}/${snapshot.vehicles.length}`,
      sub: `${standbyCount} ready on standby`,
    },
    {
      title: "Requests",
      value: `${pendingHitlCount + kpis.criticalZones}`,
      sub: `${pendingHitlCount} HITL · ${kpis.activeReliefZones} camp deficits`,
    },
    {
      title: "Deliveries",
      value: `${simulation.deliveriesCompleted}`,
      sub: `${activePipeline} active in pipeline`,
    },
    {
      title: "Working",
      value: "5/5",
      sub: simulation.geminiEnabled
        ? "Gemini AI swarm aligned"
        : "Multi-agent swarm aligned",
    },
  ];

  return (
    <div className="space-y-3 shrink-0">
      {/* Top Operations Title + Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "h-2.5 w-2.5 rounded-full",
                sseConnected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
              )}
            />
            <h1 className="text-xs font-mono font-bold tracking-widest uppercase text-slate-200">
              EMERGENCY OPERATIONS CENTRE
            </h1>
            {simulation.geminiEnabled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-[10px] font-mono text-cyan-300">
                <Sparkles className="h-2.5 w-2.5" /> GEMINI 3.5 LIVE
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Autonomous Emergency Response & Supply Chain Logistics Swarm ({simulation.locationName})
          </p>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-700/80 bg-[#121A2D] p-0.5">
            <button
              onClick={onToggleRun}
              disabled={busyAction === "sim"}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition",
                simulation.isRunning
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-300"
              )}
            >
              {simulation.isRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" /> Sim Telemetry: Live
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> Sim Telemetry: Paused
                </>
              )}
            </button>
            {[1, 5, 10].map((spd) => (
              <button
                key={spd}
                onClick={() => onSetSpeed(spd)}
                className={cn(
                  "px-2 py-1 rounded text-[11px] font-mono transition",
                  simulation.speedMultiplier === spd
                    ? "bg-slate-800 text-cyan-300 font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            onClick={onStep}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121A2D] hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 transition"
          >
            <StepForward className="h-3.5 w-3.5 text-cyan-400" />
            Step Fleet GPS
          </button>

          <button
            onClick={onRunAiPlanner}
            disabled={busyAction === "chaos"}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-blue-500 hover:from-indigo-400 hover:to-blue-400 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(99,102,241,0.35)] transition"
          >
            <Zap className="h-3.5 w-3.5" />
            Trigger Crisis / AI Reroute
          </button>
        </div>
      </div>

      {/* 6 KPI Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
        {kpiCards.map((card) => (
          <div
            key={card.title}
            className="rounded-xl border border-slate-800/90 bg-[#111828]/95 px-3.5 py-2.5"
          >
            <div className="text-[11px] font-medium text-slate-400">
              {card.title}
            </div>
            <div className="text-xl font-bold font-mono text-white mt-0.5">
              {card.value}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              {card.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Focus Sector Bar + Live GPS / Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-400 mr-1">
            Quick Focus Sector:
          </span>
          {QUICK_SECTORS.map((sec) => {
            const active = simulation.locationName
              .toLowerCase()
              .includes(sec.query.split(",")[0].toLowerCase());
            return (
              <button
                key={sec.label}
                disabled={busyAction === "location"}
                onClick={() => onSearchLocation(sec.query)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] font-medium border transition",
                  active
                    ? "bg-indigo-500/20 border-indigo-400/50 text-indigo-200"
                    : "bg-[#111828] border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white"
                )}
              >
                {sec.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (cityInput.trim()) {
                onSearchLocation(cityInput.trim());
                setCityInput("");
              }
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="Custom city or lat,lng..."
              className="w-40 bg-[#0D1322] border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={busyAction === "location"}
              className="p-1.5 rounded-lg bg-[#121A2D] hover:bg-slate-800 border border-slate-800 text-slate-300"
              title="Deploy to Location"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </form>
          <button
            type="button"
            disabled={busyAction === "location"}
            onClick={onUseGpsLocation}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 text-xs font-medium transition"
          >
            <Crosshair className="h-3.5 w-3.5" /> My GPS
          </button>
          {locationError && (
            <span className="text-[11px] text-rose-400">{locationError}</span>
          )}
        </div>
      </div>
    </div>
  );
}
