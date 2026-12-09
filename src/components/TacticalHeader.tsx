"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  Cpu,
  Crosshair,
  Flame,
  Map,
  MapPin,
  Package,
  Pause,
  Play,
  Radio,
  Search,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Truck,
  Waves,
  Zap,
} from "lucide-react";
import { CommandCenterSnapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

export type ActiveTab = "command" | "supply" | "fleet" | "analytics";

interface TacticalHeaderProps {
  snapshot: CommandCenterSnapshot;
  activeTab: ActiveTab;
  sseConnected: boolean;
  busyAction: string | null;
  locationError: string | null;
  onSelectTab: (tab: ActiveTab) => void;
  onToggleRun: () => void;
  onSetSpeed: (speed: number) => void;
  onStep: () => void;
  onSwitchScenario: (scenarioKey: string) => void;
  onInjectChaos: (chaosType: string) => void;
  onUseGpsLocation: () => void;
  onSearchLocation: (query: string) => void;
}

export function TacticalHeader({
  snapshot,
  activeTab,
  sseConnected,
  busyAction,
  locationError,
  onSelectTab,
  onToggleRun,
  onSetSpeed,
  onStep,
  onSwitchScenario,
  onInjectChaos,
  onUseGpsLocation,
  onSearchLocation,
}: TacticalHeaderProps) {
  const [chaosOpen, setChaosOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const { simulation } = snapshot;

  const tabs: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: "command", label: "Live Map", icon: <Map className="h-3.5 w-3.5" /> },
    { id: "supply", label: "Supply", icon: <Package className="h-3.5 w-3.5" /> },
    { id: "fleet", label: "Fleet", icon: <Truck className="h-3.5 w-3.5" /> },
    {
      id: "analytics",
      label: "Analytics",
      icon: <BarChart3 className="h-3.5 w-3.5" />,
    },
  ];

  const chaosItems = [
    {
      id: "FLASH_FLOOD_HWY9",
      label: "Flash Flood on Highway 9",
      sub: "1.85m breach -> Sentinel + Pathfinder detour",
      icon: Waves,
      color: "text-cyan-400",
    },
    {
      id: "SPIKE_MEDICAL_ZONE_C",
      label: "Spike Medical Demand (Zone C)",
      sub: "+140 trauma kits -> Commander HITL escalation",
      icon: Flame,
      color: "text-rose-400",
    },
    {
      id: "VEHICLE_BREAKDOWN",
      label: "Simulate Vehicle Breakdown",
      sub: "Disables active convoy -> Fleet auto-recovery",
      icon: Truck,
      color: "text-amber-400",
    },
    {
      id: "BRIDGE_CLOSURE",
      label: "Collapse Sector 4 Bridge",
      sub: "Structural failure -> Surface & boat detour",
      icon: AlertTriangle,
      color: "text-red-400",
    },
  ];

  return (
    <header className="h-14 border-b border-slate-800/80 bg-[#0B111E]/95 backdrop-blur-md px-4 flex items-center justify-between gap-3 z-40 shrink-0">
      {/* Left: Brand + Tabs */}
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center">
            <ShieldAlert className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="leading-none">
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-bold tracking-wider text-sm text-white">
                AEGIS-FLOW
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-mono font-semibold",
                  sseConnected
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-amber-500/15 text-amber-400"
                )}
              >
                <Radio className="h-2.5 w-2.5 animate-pulse" />
                {sseConnected ? "LIVE" : "SYNC"}
              </span>
              <span
                className={cn(
                  "hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-mono",
                  simulation.geminiEnabled
                    ? "bg-cyan-500/15 text-cyan-300"
                    : "bg-slate-800 text-slate-400"
                )}
              >
                {simulation.geminiEnabled ? (
                  <>
                    <Sparkles className="h-2.5 w-2.5" /> GEMINI
                  </>
                ) : (
                  <>
                    <Cpu className="h-2.5 w-2.5" /> OFFLINE
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Integrated Navigation Tabs */}
        <nav className="flex items-center bg-[#090D16] border border-slate-800/90 rounded-lg p-0.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition",
                activeTab === tab.id
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <span className={activeTab === tab.id ? "text-cyan-400" : ""}>
                {tab.icon}
              </span>
              <span className="hidden md:inline">{tab.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Right: Location Popover, Incident Select, Sim Controls, Inject Chaos */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Location Popover */}
        <div className="relative">
          <button
            onClick={() => setLocationOpen((o) => !o)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0F1623] hover:bg-slate-800/80 border border-slate-800 text-xs text-slate-200 transition"
            title="Change Operational Location"
          >
            <MapPin className="h-3.5 w-3.5 text-cyan-400" />
            <span className="max-w-[120px] truncate hidden sm:inline font-medium">
              {simulation.locationName}
            </span>
            <ChevronDown className="h-3 w-3 text-slate-400" />
          </button>

          {locationOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setLocationOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-72 rounded-xl bg-[#0F1623] border border-slate-700/80 shadow-2xl p-3 z-50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    Operational Theater
                  </span>
                  <span className="text-[10px] font-mono text-cyan-400">
                    {simulation.centerLat.toFixed(3)}, {simulation.centerLng.toFixed(3)}
                  </span>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (locationQuery.trim()) {
                      onSearchLocation(locationQuery.trim());
                      setLocationQuery("");
                      setLocationOpen(false);
                    }
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    placeholder="City or lat, lng..."
                    className="flex-1 bg-[#090D16] border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === "location"}
                    className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-cyan-500/20 text-slate-200 hover:text-cyan-300 text-xs transition"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </form>

                <button
                  type="button"
                  disabled={busyAction === "location"}
                  onClick={() => {
                    setLocationOpen(false);
                    onUseGpsLocation();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 text-xs font-medium transition"
                >
                  <Crosshair className="h-3.5 w-3.5" /> Use My Current GPS
                </button>

                {locationError && (
                  <div className="text-[11px] text-rose-400">{locationError}</div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Compact Scenario Selector */}
        <select
          value={simulation.scenarioKey}
          disabled={busyAction !== null}
          onChange={(e) => onSwitchScenario(e.target.value)}
          className="hidden xl:block bg-[#0F1623] border border-slate-800 hover:border-slate-600 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
        >
          <option value="coastal-cyclone">Coastal Cyclone & Flooding</option>
          <option value="urban-earthquake">Urban Earthquake & Collapse</option>
        </select>

        {/* Simulation Playback Controls */}
        <div className="flex items-center bg-[#090D16] border border-slate-800 rounded-lg p-0.5">
          <button
            onClick={onToggleRun}
            disabled={busyAction === "sim"}
            className={cn(
              "flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition",
              simulation.isRunning
                ? "text-amber-300 hover:bg-amber-500/15"
                : "text-emerald-300 hover:bg-emerald-500/15"
            )}
          >
            {simulation.isRunning ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            onClick={onStep}
            title="Step +1 Tick"
            className="p-1 text-slate-400 hover:text-cyan-300 rounded-md transition"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <div className="h-3.5 w-px bg-slate-800 mx-0.5" />
          {[1, 5, 10].map((spd) => (
            <button
              key={spd}
              onClick={() => onSetSpeed(spd)}
              className={cn(
                "px-1.5 py-0.5 rounded text-[11px] font-mono transition",
                simulation.speedMultiplier === spd
                  ? "bg-cyan-500/20 text-cyan-300 font-semibold"
                  : "text-slate-500 hover:text-slate-200"
              )}
            >
              {spd}x
            </button>
          ))}
        </div>

        {/* Inject Chaos Button */}
        <div className="relative">
          <button
            onClick={() => setChaosOpen((o) => !o)}
            disabled={busyAction === "chaos"}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold transition"
          >
            <Zap className="h-3.5 w-3.5 text-rose-400" />
            <span className="hidden sm:inline">Inject Chaos</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {chaosOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setChaosOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-72 rounded-xl bg-[#0F1623] border border-slate-700/80 shadow-2xl p-1.5 z-50">
                <div className="px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-wider text-rose-400 border-b border-slate-800">
                  Trigger Live Crisis Event
                </div>
                {chaosItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setChaosOpen(false);
                        onInjectChaos(item.id);
                      }}
                      className="w-full text-left flex items-start gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-800/80 transition mt-0.5"
                    >
                      <Icon className={cn("h-4 w-4 mt-0.5 shrink-0", item.color)} />
                      <div>
                        <div className="text-xs font-medium text-slate-100">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-slate-400 leading-tight mt-0.5">
                          {item.sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
