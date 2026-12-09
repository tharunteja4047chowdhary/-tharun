"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AgentStreamPanel } from "@/components/AgentStreamPanel";
import { AnalyticsView } from "@/components/AnalyticsView";
import { FleetInspectorView } from "@/components/FleetInspectorView";
import { FloatingKpiHud } from "@/components/FloatingKpiHud";
import { SupplyMatrixView } from "@/components/SupplyMatrixView";
import { ActiveTab, TacticalHeader } from "@/components/TacticalHeader";
import { CommandCenterSnapshot, ResourceType } from "@/lib/types";

const TacticalMap = dynamic(() => import("@/components/TacticalMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[420px] rounded-xl border border-slate-800 bg-[#070B12] flex items-center justify-center text-xs font-mono text-cyan-400">
      Initializing Geospatial Command Layer...
    </div>
  ),
});

export default function AegisFlowPage() {
  const [snapshot, setSnapshot] = useState<CommandCenterSnapshot | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("command");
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
            ? "Permission denied — enter a city name instead"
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
      <div className="min-h-screen bg-[#090D16] flex flex-col items-center justify-center gap-3 text-cyan-400 font-mono">
        <div className="h-10 w-10 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
        <div className="text-sm tracking-widest uppercase">
          Bootstrapping AEGIS-FLOW Command...
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#090D16] text-slate-100">
      <TacticalHeader
        snapshot={snapshot}
        activeTab={activeTab}
        sseConnected={sseConnected}
        busyAction={busyAction}
        locationError={locationError}
        onSelectTab={setActiveTab}
        onToggleRun={handleToggleRun}
        onSetSpeed={handleSetSpeed}
        onStep={handleStep}
        onSwitchScenario={handleSwitchScenario}
        onInjectChaos={handleInjectChaos}
        onUseGpsLocation={handleUseGpsLocation}
        onSearchLocation={handleSearchLocation}
      />

      {/* Main Workspace */}
      <main className="flex-1 overflow-hidden p-3">
        {activeTab === "command" && (
          <div className="flex flex-col lg:flex-row gap-3 h-full overflow-hidden">
            {/* Map-First Canvas with Floating Glass KPI HUD */}
            <div className="relative flex-1 min-h-[380px] h-full overflow-hidden">
              <div className="pointer-events-none absolute top-3 left-3 right-3 z-[450]">
                <FloatingKpiHud snapshot={snapshot} />
              </div>
              <TacticalMap
                snapshot={snapshot}
                focusCoord={focusCoord}
                selectedVehicleId={selectedVehicleId}
                onSelectVehicle={(id) => setSelectedVehicleId(id)}
              />
            </div>

            {/* Unified Operations Dock (AI Stream + Zones & Fleet) */}
            <div className="w-full lg:w-[370px] xl:w-[400px] h-[340px] lg:h-full shrink-0 overflow-hidden">
              <AgentStreamPanel
                snapshot={snapshot}
                busyAction={busyAction}
                selectedVehicleId={selectedVehicleId}
                onHitlDecision={handleHitlDecision}
                onFocusCoord={(lat, lng) =>
                  setFocusCoord({ lat, lng, key: Date.now() })
                }
                onSelectVehicle={(id) => setSelectedVehicleId(id)}
              />
            </div>
          </div>
        )}

        {activeTab === "supply" && (
          <SupplyMatrixView
            snapshot={snapshot}
            busyAction={busyAction}
            onCreateManualDispatch={handleCreateManualDispatch}
          />
        )}

        {activeTab === "fleet" && (
          <FleetInspectorView
            snapshot={snapshot}
            selectedVehicleId={selectedVehicleId}
            onSelectVehicle={(id) => setSelectedVehicleId(id)}
          />
        )}

        {activeTab === "analytics" && <AnalyticsView snapshot={snapshot} />}
      </main>
    </div>
  );
}
