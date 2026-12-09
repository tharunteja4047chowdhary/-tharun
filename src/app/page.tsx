"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Bot, ChevronRight, ShieldAlert, Sparkles } from "lucide-react";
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
import { CommandCenterSnapshot, ResourceType } from "@/lib/types";

const TacticalMap = dynamic(() => import("@/components/TacticalMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[420px] rounded-xl border border-slate-800 bg-[#070B12] flex items-center justify-center text-xs font-mono text-cyan-400">
      Initializing Regional Logistics & Hazard Map...
    </div>
  ),
});

export default function AegisFlowPage() {
  const [snapshot, setSnapshot] = useState<CommandCenterSnapshot | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [focusCoord, setFocusCoord] = useState<{
    lat: number;
    lng: number;
    key: number;
  } | null>(null);

  useEffect(() => {
    let mounted = true;

    fetch("/api/state")
      .then((res) => res.json())
      .then((data: CommandCenterSnapshot) => {
        if (mounted && data?.simulation) {
          setSnapshot(data);
        }
      })
      .catch(() => undefined);

    const es = new EventSource("/api/stream");
    es.onopen = () => {
      if (mounted) setSseConnected(true);
    };
    es.onmessage = (ev) => {
      if (!mounted) return;
      try {
        const data = JSON.parse(ev.data) as CommandCenterSnapshot;
        if (data?.simulation) {
          setSnapshot(data);
          setSseConnected(true);
        }
      } catch {
        // Ignore malformed frame
      }
    };
    es.onerror = () => {
      if (mounted) setSseConnected(false);
    };

    return () => {
      mounted = false;
      es.close();
    };
  }, []);

  const postAction = useCallback(
    async (url: string, body: Record<string, unknown>, key: string) => {
      setBusyAction(key);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.ok) {
          const updated = (await res.json()) as CommandCenterSnapshot;
          if (updated?.simulation) setSnapshot(updated);
        }
      } finally {
        setBusyAction(null);
      }
    },
    []
  );

  const handleToggleRun = () => {
    if (!snapshot) return;
    postAction(
      "/api/simulation",
      { isRunning: !snapshot.simulation.isRunning },
      "sim"
    );
  };

  const handleSetSpeed = (speedMultiplier: number) => {
    postAction("/api/simulation", { speedMultiplier }, "sim");
  };

  const handleStep = () => {
    postAction("/api/simulation", { action: "step" }, "sim");
  };

  const handleSwitchScenario = (scenarioKey: string) => {
    postAction("/api/simulation", { scenarioKey }, "sim");
  };

  const handleResetDemo = () => {
    if (!snapshot) return;
    postAction(
      "/api/simulation",
      { scenarioKey: snapshot.simulation.scenarioKey },
      "sim"
    );
  };

  const handleInjectChaos = (chaosType: string) => {
    postAction("/api/chaos", { chaosType }, "chaos");
  };

  const handleHitlDecision = (orderId: string, decision: "APPROVE" | "OVERRIDE") => {
    postAction("/api/hitl", { orderId, decision }, "hitl");
  };

  const handleCreateManualDispatch = (params: {
    supplierId: string;
    reliefZoneId: string;
    resourceType: ResourceType;
    quantity: number;
  }) => {
    postAction("/api/dispatch", params, "dispatch");
  };

  const handleUseGpsLocation = useCallback(() => {
    setLocationError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("Browser GPS unavailable");
      return;
    }
    setBusyAction("location");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }),
          });
          if (res.ok) {
            const updated = (await res.json()) as CommandCenterSnapshot;
            if (updated?.simulation) setSnapshot(updated);
          } else {
            const err = await res.json().catch(() => ({}));
            setLocationError(err.error || "Failed to apply GPS location");
          }
        } finally {
          setBusyAction(null);
        }
      },
      (err) => {
        setBusyAction(null);
        setLocationError(
          err.code === 1
            ? "Location permission denied — enter a city name"
            : "Unable to acquire GPS fix"
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  const handleSearchLocation = useCallback(async (query: string) => {
    setLocationError(null);
    setBusyAction("location");
    try {
      const res = await fetch("/api/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      if (res.ok) {
        const updated = (await res.json()) as CommandCenterSnapshot;
        if (updated?.simulation) setSnapshot(updated);
      } else {
        const err = await res.json().catch(() => ({}));
        setLocationError(err.error || "Location not found");
      }
    } finally {
      setBusyAction(null);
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
      {/* Left Navigation Sidebar */}
      <SidebarNav
        snapshot={snapshot}
        activeSection={activeSection}
        busyAction={busyAction}
        onSelectSection={setActiveSection}
        onResetDemo={handleResetDemo}
      />

      {/* Right Main Operations Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden p-4 gap-3 bg-[#090D16]">
        <OperationsHeader
          snapshot={snapshot}
          sseConnected={sseConnected}
          busyAction={busyAction}
          locationError={locationError}
          onToggleRun={handleToggleRun}
          onSetSpeed={handleSetSpeed}
          onStep={handleStep}
          onRunAiPlanner={() => handleInjectChaos("FLASH_FLOOD_HWY9")}
          onUseGpsLocation={handleUseGpsLocation}
          onSearchLocation={handleSearchLocation}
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

              {/* Compact Bottom Live Swarm Ticker */}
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
                  <div className="flex items-center gap-2 shrink-0">
                    {pendingHitlCount > 0 && (
                      <button
                        onClick={() => setActiveSection("requests")}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-semibold animate-pulse"
                      >
                        <ShieldAlert className="h-3 w-3" /> {pendingHitlCount} HITL
                      </button>
                    )}
                    <button
                      onClick={() => setActiveSection("swarm")}
                      className="flex items-center gap-1 text-xs font-medium text-indigo-300 hover:text-indigo-200 transition"
                    >
                      Open Swarm Stream <ChevronRight className="h-3.5 w-3.5" />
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
                onHitlDecision={handleHitlDecision}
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
              onSwitchScenario={handleSwitchScenario}
              onInjectChaos={handleInjectChaos}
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
              onCreateManualDispatch={handleCreateManualDispatch}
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
              onHitlDecision={handleHitlDecision}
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
