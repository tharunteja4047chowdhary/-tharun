"use client";

import React from "react";
import { Activity, Flame, Gauge, ShieldAlert, Truck } from "lucide-react";
import { CommandCenterSnapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

interface FloatingKpiHudProps {
  snapshot: CommandCenterSnapshot;
}

export function FloatingKpiHud({ snapshot }: FloatingKpiHudProps) {
  const { simulation, kpis } = snapshot;

  const items = [
    {
      label: "Relief Zones",
      value: `${kpis.activeReliefZones}`,
      sub: `${kpis.criticalZones} critical`,
      icon: Activity,
      tone: kpis.criticalZones > 0 ? "text-rose-400" : "text-emerald-400",
    },
    {
      label: "Unmet Demand",
      value: kpis.unmetCriticalDemand.toLocaleString(),
      sub: `${kpis.fulfillmentRatePct}% fulfilled`,
      icon: Flame,
      tone: "text-amber-400",
    },
    {
      label: "Active Fleet",
      value: `${kpis.activeFleetInTransit}/${snapshot.vehicles.length}`,
      sub: `${simulation.deliveriesCompleted} delivered`,
      icon: Truck,
      tone: "text-cyan-400",
    },
    {
      label: "Hazards Avoided",
      value: `${kpis.blockedRoutesAvoided}`,
      sub: `${simulation.autonomousReroutes} reroutes`,
      icon: ShieldAlert,
      tone: "text-emerald-400",
    },
    {
      label: "Avg ETA",
      value: `${kpis.avgDeliveryEta}m`,
      sub: `${simulation.speedMultiplier}x speed`,
      icon: Gauge,
      tone: "text-blue-400",
    },
  ];

  return (
    <div className="pointer-events-auto grid grid-cols-2 sm:grid-cols-5 gap-px rounded-xl overflow-hidden border border-slate-700/70 bg-slate-800/60 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="bg-[#0B111E]/90 px-3 py-2 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-[10px] font-medium text-slate-400 truncate">
                {item.label}
              </div>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-sm font-semibold font-mono text-white">
                  {item.value}
                </span>
                <span className={cn("text-[10px] font-mono truncate", item.tone)}>
                  {item.sub}
                </span>
              </div>
            </div>
            <Icon className={cn("h-4 w-4 shrink-0 opacity-85", item.tone)} />
          </div>
        );
      })}
    </div>
  );
}
