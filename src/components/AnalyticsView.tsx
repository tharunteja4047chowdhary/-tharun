"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Clock, Download, FileText, ShieldCheck } from "lucide-react";
import { CommandCenterSnapshot } from "@/lib/types";
import { cn, formatTimeShort } from "@/lib/utils";

interface AnalyticsViewProps {
  snapshot: CommandCenterSnapshot;
}

export function AnalyticsView({ snapshot }: AnalyticsViewProps) {
  const totalEmergencies = snapshot.hazards.length;
  const criticalEmergencies = snapshot.hazards.filter(
    (h) => h.severity === "CRITICAL"
  ).length;
  const availableVehicles = snapshot.vehicles.filter(
    (v) => v.status === "IDLE"
  ).length;
  const totalAvailableSupplies = snapshot.suppliers.reduce(
    (acc, s) =>
      acc + s.waterStock + s.medicalStock + s.foodStock + s.shelterStock + s.fuelStock,
    0
  );
  const reliefCampCapacity = snapshot.reliefZones.reduce(
    (acc, z) => acc + z.population,
    0
  );
  const activeMissions = snapshot.dispatches.filter(
    (d) => d.status === "IN_TRANSIT" || d.status === "REROUTED"
  ).length;

  const exportCsv = () => {
    const headers = [
      "OrderCode",
      "ResourceType",
      "Quantity",
      "Supplier",
      "ReliefZone",
      "Vehicle",
      "Status",
      "PriorityScore",
      "CreatedAt",
    ];
    const rows = snapshot.dispatches.map((d) => [
      d.orderCode,
      d.resourceType,
      d.quantity,
      `"${(d.supplierName ?? "").replace(/"/g, '""')}"`,
      `"${(d.reliefZoneName ?? "").replace(/"/g, '""')}"`,
      d.vehicleCallsign ?? "",
      d.status,
      d.priorityScore,
      d.createdAt,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aegis-flow-report-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const win = window.open("", "_blank", "width=960,height=720");
    if (!win) return;
    const rowsHtml = snapshot.dispatches
      .slice(0, 25)
      .map(
        (d) =>
          `<tr><td>${d.orderCode}</td><td>${d.quantity} ${d.resourceType}</td><td>${d.supplierName}</td><td>${d.reliefZoneName}</td><td>${d.vehicleCallsign}</td><td>${d.status}</td></tr>`
      )
      .join("");
    win.document.write(`
      <html><head><title>AEGIS-FLOW Emergency Operations Report</title>
      <style>
        body{font-family:system-ui,sans-serif;padding:24px;color:#0f172a}
        h1{margin:0 0 4px}
        .meta{color:#475569;font-size:13px;margin-bottom:16px}
        .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:18px}
        .card{border:1px solid #cbd5e1;border-radius:8px;padding:10px}
        table{width:100%;border-collapse:collapse;font-size:12px}
        th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
        th{background:#f1f5f9}
      </style></head><body>
      <h1>EMERGENCY OPERATIONS CENTRE — Situation & Supply Report</h1>
      <div class="meta">Theater: ${snapshot.simulation.locationName} | Generated: ${new Date().toLocaleString()}</div>
      <div class="grid">
        <div class="card"><b>Total Emergencies:</b> ${totalEmergencies} (${criticalEmergencies} Critical)</div>
        <div class="card"><b>Available Vehicles:</b> ${availableVehicles} / ${snapshot.vehicles.length}</div>
        <div class="card"><b>Total Supplies:</b> ${totalAvailableSupplies.toLocaleString()} units</div>
        <div class="card"><b>Relief Camp Pop.:</b> ${reliefCampCapacity.toLocaleString()}</div>
        <div class="card"><b>Active Missions:</b> ${activeMissions}</div>
        <div class="card"><b>Fulfillment Rate:</b> ${snapshot.kpis.fulfillmentRatePct}% (Avg ETA ${snapshot.kpis.avgDeliveryEta}m)</div>
      </div>
      <h3>Recent Dispatch Manifests</h3>
      <table><thead><tr><th>Order</th><th>Cargo</th><th>Supplier</th><th>Destination</th><th>Unit</th><th>Status</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){window.print();}</script>
      </body></html>
    `);
    win.document.close();
  };

  const zoneCoverageData = snapshot.reliefZones.map((z) => {
    const need = z.waterNeed + z.medicalNeed + z.foodNeed + z.shelterNeed + z.fuelNeed;
    const del =
      z.waterDelivered +
      z.medicalDelivered +
      z.foodDelivered +
      z.shelterDelivered +
      z.fuelDelivered;
    return {
      zone: z.code,
      fulfilledPct: need > 0 ? Math.min(100, Math.round((del / need) * 100)) : 100,
      ttd: z.timeToDepletionMin,
    };
  });

  return (
    <div className="h-full overflow-y-auto space-y-4 pr-1">
      {/* Executive Summary Bar + Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111828] p-3.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 flex-1">
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Total Emergencies</div>
            <div className="text-base font-bold font-mono text-white">
              {totalEmergencies} <span className="text-xs text-rose-400">({criticalEmergencies} crit)</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Available Vehicles</div>
            <div className="text-base font-bold font-mono text-cyan-300">
              {availableVehicles}/{snapshot.vehicles.length}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Available Supplies</div>
            <div className="text-base font-bold font-mono text-emerald-300">
              {totalAvailableSupplies.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Camp Capacity</div>
            <div className="text-base font-bold font-mono text-white">
              {reliefCampCapacity.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Active Missions</div>
            <div className="text-base font-bold font-mono text-amber-300">
              {activeMissions}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Fulfillment</div>
            <div className="text-base font-bold font-mono text-emerald-400">
              {snapshot.kpis.fulfillmentRatePct}%
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={exportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D1322] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition"
          >
            <Download className="h-3.5 w-3.5 text-cyan-400" /> Export CSV
          </button>
          <button
            onClick={exportPdf}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white transition"
          >
            <FileText className="h-3.5 w-3.5" /> Export PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Supply Fulfillment Trajectory */}
        <div className="rounded-xl border border-slate-800 bg-[#0F1623]/95 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-emerald-400" />
              Supply Fulfillment vs. Unmet Demand
            </h3>
            <span className="text-[10px] font-mono text-slate-400">Live Tick Series</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={snapshot.telemetry}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="tick" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0F1623",
                    borderColor: "#334155",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Area
                  type="monotone"
                  dataKey="fulfilledUnits"
                  name="Fulfilled Units"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.22}
                />
                <Area
                  type="monotone"
                  dataKey="unmetDemand"
                  name="Unmet Demand"
                  stroke="#F59E0B"
                  fill="#F59E0B"
                  fillOpacity={0.18}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ETA & Reroutes Saved */}
        <div className="rounded-xl border border-slate-800 bg-[#0F1623]/95 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
              <Clock className="h-4 w-4 text-cyan-400" />
              Avg Delivery ETA (min) & Autonomous Reroutes Saved
            </h3>
            <span className="text-[10px] font-mono text-slate-400">Pathfinder Telemetry</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={snapshot.telemetry}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="tick" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0F1623",
                    borderColor: "#334155",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line
                  type="monotone"
                  dataKey="avgEta"
                  name="Avg ETA (min)"
                  stroke="#06B6D4"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="reroutesSaved"
                  name="Reroutes Saved"
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Zone Fulfillment Bar Chart + Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0F1623]/95 p-4">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300 mb-3">
            Zone Fulfillment Coverage (%)
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneCoverageData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="zone" stroke="#64748B" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0F1623",
                    borderColor: "#334155",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="fulfilledPct"
                  name="Fulfilled %"
                  fill="#06B6D4"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0F1623]/95 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800 bg-[#0B111E] flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Dispatch Manifest Audit Trail
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {snapshot.dispatches.length} orders
            </span>
          </div>
          <div className="max-h-60 overflow-y-auto">
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-[#090D16] text-[10px] uppercase text-slate-400 border-b border-slate-800 sticky top-0">
                <tr>
                  <th className="px-3 py-2">Order</th>
                  <th className="px-3 py-2">Cargo</th>
                  <th className="px-3 py-2">Route</th>
                  <th className="px-3 py-2">Unit</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {snapshot.dispatches.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-800/35">
                    <td className="px-3 py-2 font-bold text-white">{d.orderCode}</td>
                    <td className="px-3 py-2 text-cyan-300">
                      {d.quantity} {d.resourceType}
                    </td>
                    <td className="px-3 py-2 font-sans text-slate-300 truncate max-w-[190px]">
                      {d.supplierName?.split("·")[0]} → {d.reliefZoneName?.split("·")[0]}
                    </td>
                    <td className="px-3 py-2 text-slate-300">{d.vehicleCallsign}</td>
                    <td className="px-3 py-2">
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded text-[10px] border",
                          d.status === "DELIVERED"
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : d.status === "PENDING_HITL"
                            ? "bg-rose-500/15 text-rose-400 border-rose-500/35"
                            : d.status === "REROUTED"
                            ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
                            : "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
                        )}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-500">
                      {formatTimeShort(d.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
