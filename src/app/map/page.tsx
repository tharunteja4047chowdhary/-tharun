"use client";

import React from "react";
import dynamic from "next/dynamic";
import { SidebarNav } from "@/components/SidebarNav";
import { useCommandCenter } from "@/lib/useCommandCenter";

const FullPageMapWorkspace = dynamic(
  () => import("@/components/FullPageMapWorkspace"),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 h-full flex items-center justify-center bg-[#090D16] text-xs font-mono text-cyan-400">
        Loading Full-Page Satellite GIS Map...
      </div>
    ),
  }
);

export default function DedicatedMapPage() {
  const {
    snapshot,
    operatorProfile,
    busyAction,
    locationError,
    resetDemo,
    useGpsLocation,
    searchLocation,
    createManualDispatch,
    logout,
  } = useCommandCenter();

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#090D16] flex flex-col items-center justify-center gap-3 text-indigo-400 font-mono">
        <div className="h-10 w-10 rounded-full border-2 border-indigo-500/30 border-t-indigo-400 animate-spin" />
        <div className="text-sm tracking-widest uppercase">
          Connecting Satellite GIS & Fleet Telemetry...
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#090D16] text-slate-100">
      <SidebarNav
        snapshot={snapshot}
        operatorProfile={operatorProfile}
        busyAction={busyAction}
        onResetDemo={resetDemo}
        onLogout={logout}
      />
      <FullPageMapWorkspace
        snapshot={snapshot}
        busyAction={busyAction}
        locationError={locationError}
        onUseGpsLocation={useGpsLocation}
        onSearchLocation={searchLocation}
        onCreateManualDispatch={createManualDispatch}
      />
    </div>
  );
}
