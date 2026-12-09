"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  Compass,
  Cpu,
  LogOut,
  Map as MapIcon,
  MapPin,
  PackageCheck,
  RotateCcw,
  ShieldAlert,
  Truck,
  UserCheck,
  Warehouse,
} from "lucide-react";
import { CommandCenterSnapshot } from "@/lib/types";
import { OperatorProfileInfo } from "@/lib/useCommandCenter";
import { cn } from "@/lib/utils";

export type NavSection =
  | "dashboard"
  | "swarm"
  | "planner"
  | "emergencies"
  | "inventory"
  | "suppliers"
  | "fleet"
  | "requests"
  | "analytics"
  | "notifications";

interface SidebarNavProps {
  snapshot: CommandCenterSnapshot;
  operatorProfile?: OperatorProfileInfo | null;
  activeSection?: NavSection;
  busyAction: string | null;
  onSelectSection?: (section: NavSection) => void;
  onResetDemo: () => void;
  onLogout?: () => void;
}

export function SidebarNav({
  snapshot,
  operatorProfile,
  activeSection = "dashboard",
  busyAction,
  onSelectSection,
  onResetDemo,
  onLogout,
}: SidebarNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isMapPage = pathname === "/map";

  const emergencyCount = snapshot.hazards.length;
  const deficitCount = snapshot.reliefZones.filter(
    (z) => z.urgency === "CRITICAL" || z.urgency === "HIGH"
  ).length;
  const pendingRequests = snapshot.dispatches.filter(
    (d) =>
      d.status === "PENDING_HITL" ||
      d.status === "IN_TRANSIT" ||
      d.status === "REROUTED"
  ).length;
  const criticalNotifs = snapshot.logs.filter(
    (l) => l.severity === "CRITICAL" || l.severity === "WARN"
  ).length;

  const navItems: Array<{
    id: NavSection | "map";
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeColor?: string;
    href?: string;
  }> = [
    {
      id: "dashboard",
      label: "Command Dashboard",
      icon: <Activity className="h-4 w-4" />,
    },
    {
      id: "swarm",
      label: "AI Agent Swarm",
      icon: <Cpu className="h-4 w-4" />,
    },
    {
      id: "planner",
      label: "AI Mission Planner",
      icon: <Compass className="h-4 w-4" />,
    },
    {
      id: "map",
      label: "MAP",
      icon: <MapIcon className="h-4 w-4" />,
      href: "/map",
    },
    {
      id: "emergencies",
      label: "Emergencies",
      icon: <ShieldAlert className="h-4 w-4" />,
      badge: emergencyCount,
      badgeColor: "bg-rose-500 text-white",
    },
    {
      id: "inventory",
      label: "Supply Inventory",
      icon: <Boxes className="h-4 w-4" />,
      badge: deficitCount,
      badgeColor: "bg-amber-500 text-slate-950",
    },
    {
      id: "suppliers",
      label: "Suppliers",
      icon: <Warehouse className="h-4 w-4" />,
    },
    {
      id: "fleet",
      label: "Fleet & Vehicles",
      icon: <Truck className="h-4 w-4" />,
    },
    {
      id: "requests",
      label: "Relief Requests",
      icon: <PackageCheck className="h-4 w-4" />,
      badge: pendingRequests,
      badgeColor: "bg-amber-500 text-slate-950",
    },
    {
      id: "analytics",
      label: "Analytics & Reports",
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      id: "notifications",
      label: "Notification Centre",
      icon: <Bell className="h-4 w-4" />,
      badge: Math.min(99, criticalNotifs),
      badgeColor: "bg-rose-500 text-white",
    },
  ];

  const handleItemClick = (id: NavSection) => {
    if (isMapPage || !onSelectSection) {
      router.push(id === "dashboard" ? "/" : `/?section=${id}`);
    } else {
      onSelectSection(id);
    }
  };

  return (
    <aside className="w-[248px] shrink-0 bg-[#0D1322] border-r border-slate-800/80 flex flex-col h-full select-none">
      {/* Brand Card */}
      <div className="p-4 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-[0_0_20px_rgba(99,102,241,0.35)] shrink-0">
            <ShieldAlert className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold text-white tracking-tight">
              AEGIS-FLOW
            </div>
            <div className="text-[11px] text-slate-400">
              Autonomous Logistics Swarm
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-400/90 mt-3 leading-relaxed">
          When Every Second Matters, AI Coordinates Every Move.
        </p>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {navItems.map((item) => {
          const active =
            item.id === "map"
              ? isMapPage
              : !isMapPage && activeSection === item.id;

          if (item.href) {
            return (
              <Link
                key={item.id}
                href={item.href}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition",
                  active
                    ? "bg-gradient-to-r from-indigo-500/85 to-blue-600/80 text-white shadow-[0_4px_14px_rgba(79,70,229,0.35)]"
                    : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                )}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <span className={active ? "text-white" : "text-cyan-400"}>
                    {item.icon}
                  </span>
                  <span className="truncate font-semibold">{item.label}</span>
                </span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/35">
                  GIS
                </span>
              </Link>
            );
          }

          return (
            <button
              key={item.id}
              onClick={() => handleItemClick(item.id as NavSection)}
              className={cn(
                "w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition",
                active
                  ? "bg-gradient-to-r from-indigo-500/85 to-blue-600/80 text-white shadow-[0_4px_14px_rgba(79,70,229,0.35)]"
                  : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
              )}
            >
              <span className="flex items-center gap-2.5 truncate">
                <span className={active ? "text-white" : "text-slate-400"}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none",
                    item.badgeColor
                  )}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Simulation / Theater Status & Reset */}
      <div className="p-3 border-t border-slate-800/80 space-y-2.5">
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
          <div className="leading-snug min-w-0">
            <div className="font-semibold text-amber-300 flex items-center gap-1">
              <MapPin className="h-3 w-3" /> Active Theater
            </div>
            <div className="truncate text-amber-100/80">
              {snapshot.simulation.locationName}
            </div>
          </div>
        </div>

        <button
          onClick={onResetDemo}
          disabled={busyAction !== null}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#161F33] hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 transition"
        >
          <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
          Reset Demo Dataset
        </button>

        {operatorProfile && (
          <div className="rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate flex items-center gap-1">
                <UserCheck className="h-3 w-3 text-emerald-400 shrink-0" />
                {operatorProfile.full_name}
              </div>
              <div className="text-[10px] font-mono text-cyan-300 truncate">
                {operatorProfile.role} · {operatorProfile.phone}
              </div>
            </div>
            {onLogout && (
              <button
                onClick={onLogout}
                title="Logout"
                className="p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 transition shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
