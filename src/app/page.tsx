"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Bot, ChevronRight, Map as MapIcon, ShieldAlert, Sparkles } from "lucide-react";
import { AgentStreamPanel } from "@/components/AgentStreamPanel";
import { AnalyticsView } from "@/components/AnalyticsView";
import {
  EmergenciesView,
  MissionPlannerView,
  NotificationsView,
  ReliefRequestsView,
  SuppliersView,
} from "@/components/DashboardViews";
import { FleetInspectorView } from "@/components/FleetInspectorView";
import { OperationsHeader } from "@/components/OperationsHeader";
import { NavSection, SidebarNav } from "@/components/SidebarNav";
import { SupplyMatrixView } from "@/components/SupplyMatrixView";
import { useCommandCenter } from "@/lib/useCommandCenter";

const TacticalMap = dynamic(() => import("@/components/TacticalMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[420px] rounded-xl border border-slate-800 bg-[#070B12] flex items-center justify-center text-xs font-mono text-cyan-400">
      Initializing Regional Logistics & Hazard Map...
    </div>
  ),
});

const VALID_SECTIONS: NavSection[] = [
  "dashboard",
  "swarm",
  "planner",
  "emergencies",
  "inventory",
  "suppliers",
  "fleet",
  "requests",
  "analytics",
  "notifications",
];

export default function AegisFlowPage() {
  const {
    snapshot,
    operatorProfile,
    sseConnected,
    busyAction,
    locationError,
    actionError,
    clearActionError,
    toggleRun,
    setSpeed,
    stepTick,
    switchScenario,
    resetDemo,
    injectChaos,
    resolveHitl,
    createManualDispatch,
    useGpsLocation,
    searchLocation,
    logout,
  } = useCommandCenter();

  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [focusCoord, setFocusCoord] = useState<{
    lat: number;
    lng: number;
    key: number;
  } | null>(null);

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("section");
    if (param && VALID_SECTIONS.includes(param as NavSection)) {
      setActiveSection(param as NavSection);
    }
  }, []);

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#090D16] flex flex-col items-center justify-center gap-3 text-indigo-400 font-mono">
        <div className="h-10 w-10 rounded-full border-2 border-indigo-500/30 border-t-indigo-400 animate-spin" />
        <div className="text-sm tracking-widest uppercase">
          Initializing Emergency Operations Centre...
        </div>
      </div>
    );
  }

  const latestLog = snapshot.logs[0];
  const pendingHitlCount = snapshot.dispatches.filter(
    (d) => d.status === "PENDING_HITL"
  ).length;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#090D16] text-slate-100">
      {/* Persistent Left Navigation Sidebar */}
      <SidebarNav
        snapshot={snapshot}
        operatorProfile={operatorProfile}
        activeSection={activeSection}
        busyAction={busyAction}
        onSelectSection={setActiveSection}
        onResetDemo={resetDemo}
        onLogout={logout}
      />

      {/* Right Main Operations Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden p-4 gap-3 bg-[#090D16]">
        {actionError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200 flex items-center justify-between">
            <span>{actionError}</span>
            <button onClick={clearActionError} className="text-rose-300 hover:text-white font-mono">
              ✕
            </button>
          </div>
        )}
        <OperationsHeader
          snapshot={snapshot}
          sseConnected={sseConnected}
          busyAction={busyAction}
          locationError={locationError}
          onToggleRun={toggleRun}
          onSetSpeed={setSpeed}
          onStep={stepTick}
          onRunAiPlanner={() => injectChaos("FLASH_FLOOD_HWY9")}
          onUseGpsLocation={useGpsLocation}
          onSearchLocation={searchLocation}
        />

        {/* Active Section Body */}
        <main className="flex-1 min-h-0 overflow-hidden flex flex-col gap-2.5">
          {activeSection === "dashboard" && (
            <>
              <div className="flex-1 min-h-0">
                <TacticalMap
                  snapshot={snapshot}
                  focusCoord={focusCoord}
                  selectedVehicleId={selectedVehicleId}
                  onSelectVehicle={(id) => setSelectedVehicleId(id)}
                />
              </div>

              {/* Compact Bottom Live Swarm Ticker + Quick Link to Dedicated Full-Page MAP */}
              {latestLog && (
                <div className="shrink-0 rounded-xl border border-slate-800/90 bg-[#101727] px-4 py-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Bot className="h-4 w-4 text-cyan-400 shrink-0" />
                    <span className="text-[11px] font-mono font-bold text-cyan-300 shrink-0">
                      [{latestLog.fromAgent} → {latestLog.toAgent}]
                    </span>
                    <span className="text-xs text-slate-200 truncate">
                      {latestLog.message}
                    </span>
                    {latestLog.aiPowered && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-cyan-500/15 text-[10px] font-mono text-cyan-300 shrink-0">
                        <Sparkles className="h-2.5 w-2.5" /> AI
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {pendingHitlCount > 0 && (
                      <button
                        onClick={() => setActiveSection("requests")}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-semibold animate-pulse"
                      >
                        <ShieldAlert className="h-3 w-3" /> {pendingHitlCount} HITL
                      </button>
                    )}
                    <Link
                      href="/map"
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-xs font-medium text-cyan-300 transition"
                    >
                      <MapIcon className="h-3.5 w-3.5" /> Full MAP
                    </Link>
                    <button
                      onClick={() => setActiveSection("swarm")}
                      className="flex items-center gap-1 text-xs font-medium text-indigo-300 hover:text-indigo-200 transition"
                    >
                      Swarm Stream <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {activeSection === "swarm" && (
            <div className="h-full overflow-hidden">
              <AgentStreamPanel
                snapshot={snapshot}
                busyAction={busyAction}
                selectedVehicleId={selectedVehicleId}
                onHitlDecision={resolveHitl}
                onFocusCoord={(lat, lng) => {
                  setFocusCoord({ lat, lng, key: Date.now() });
                  setActiveSection("dashboard");
                }}
                onSelectVehicle={(id) => setSelectedVehicleId(id)}
              />
            </div>
          )}

          {activeSection === "planner" && (
            <MissionPlannerView
              snapshot={snapshot}
              busyAction={busyAction}
              onSwitchScenario={switchScenario}
              onInjectChaos={injectChaos}
              onAuthorizeDispatch={createManualDispatch}
            />
          )}

          {activeSection === "emergencies" && (
            <EmergenciesView
              snapshot={snapshot}
              onFocusOnMap={(lat, lng) => {
                setFocusCoord({ lat, lng, key: Date.now() });
                setActiveSection("dashboard");
              }}
            />
          )}

          {activeSection === "inventory" && (
            <SupplyMatrixView
              snapshot={snapshot}
              busyAction={busyAction}
              onCreateManualDispatch={createManualDispatch}
            />
          )}

          {activeSection === "suppliers" && (
            <SuppliersView snapshot={snapshot} />
          )}

          {activeSection === "fleet" && (
            <FleetInspectorView
              snapshot={snapshot}
              selectedVehicleId={selectedVehicleId}
              onSelectVehicle={(id) => setSelectedVehicleId(id)}
            />
          )}

          {activeSection === "requests" && (
            <ReliefRequestsView
              snapshot={snapshot}
              busyAction={busyAction}
              onHitlDecision={resolveHitl}
            />
          )}

          {activeSection === "analytics" && (
            <AnalyticsView snapshot={snapshot} />
          )}

          {activeSection === "notifications" && (
            <NotificationsView snapshot={snapshot} />
          )}
        </main>
      </div>
    </div>
  );
}
