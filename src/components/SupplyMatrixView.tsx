"use client";

import React, { useState } from "react";
import { ArrowRight, PackagePlus, Warehouse } from "lucide-react";
import { CommandCenterSnapshot, ResourceType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SupplyMatrixViewProps {
  snapshot: CommandCenterSnapshot;
  busyAction: string | null;
  onCreateManualDispatch: (params: {
    supplierId: string;
    reliefZoneId: string;
    resourceType: ResourceType;
    quantity: number;
  }) => void;
}

export function SupplyMatrixView({
  snapshot,
  busyAction,
  onCreateManualDispatch,
}: SupplyMatrixViewProps) {
  const [supplierId, setSupplierId] = useState(snapshot.suppliers[0]?.id ?? "");
  const [reliefZoneId, setReliefZoneId] = useState(
    snapshot.reliefZones[0]?.id ?? ""
  );
  const [resourceType, setResourceType] = useState<ResourceType>("WATER");
  const [quantity, setQuantity] = useState<number>(500);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || !reliefZoneId) return;
    onCreateManualDispatch({ supplierId, reliefZoneId, resourceType, quantity });
  };

  const quickDispatch = (zoneId: string, res: ResourceType, deficit: number) => {
    const stockKey =
      res === "WATER"
        ? "waterStock"
        : res === "MEDICAL"
        ? "medicalStock"
        : res === "FOOD"
        ? "foodStock"
        : res === "SHELTER"
        ? "shelterStock"
        : "fuelStock";

    const bestSup = [...snapshot.suppliers]
      .filter((s) => s[stockKey] > 0)
      .sort((a, b) => b[stockKey] - a[stockKey])[0];

    if (!bestSup) return;
    const qty = Math.min(deficit, res === "MEDICAL" ? 80 : 600, bestSup[stockKey]);
    onCreateManualDispatch({
      supplierId: bestSup.id,
      reliefZoneId: zoneId,
      resourceType: res,
      quantity: Math.max(20, qty),
    });
  };

  return (
    <div className="h-full overflow-y-auto space-y-4 pr-1">
      {/* Manual Dispatch Creator Bar */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-cyan-500/30 bg-[#0F1623] p-4 flex flex-wrap items-end gap-3"
      >
        <div className="flex items-center gap-2 mr-2 self-center">
          <PackagePlus className="h-5 w-5 text-cyan-400" />
          <div>
            <div className="text-xs font-mono font-bold uppercase text-cyan-300">
              Manual Supply Dispatch
            </div>
            <div className="text-[11px] text-slate-400">
              Override or supplement AI allocation
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-[180px]">
          <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
            Source Supplier
          </label>
          <select
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="w-full bg-[#090D16] border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
          >
            {snapshot.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-[180px]">
          <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
            Target Relief Zone
          </label>
          <select
            value={reliefZoneId}
            onChange={(e) => setReliefZoneId(e.target.value)}
            className="w-full bg-[#090D16] border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
          >
            {snapshot.reliefZones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.code} · {z.name} ({z.urgency})
              </option>
            ))}
          </select>
        </div>

        <div className="w-36">
          <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
            Resource
          </label>
          <select
            value={resourceType}
            onChange={(e) => setResourceType(e.target.value as ResourceType)}
            className="w-full bg-[#090D16] border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
          >
            <option value="WATER">WATER (L)</option>
            <option value="MEDICAL">MEDICAL (kits)</option>
            <option value="FOOD">FOOD (rations)</option>
            <option value="SHELTER">SHELTER (kits)</option>
            <option value="FUEL">FUEL (L)</option>
          </select>
        </div>

        <div className="w-28">
          <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
            Quantity
          </label>
          <input
            type="number"
            min={10}
            max={2000}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="w-full bg-[#090D16] border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-100"
          />
        </div>

        <button
          type="submit"
          disabled={busyAction === "dispatch"}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 text-cyan-200 text-xs font-semibold transition"
        >
          Launch Order <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>

      {/* Regional Suppliers Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0F1623]/95 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between bg-[#0B111E]">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-blue-300 flex items-center gap-2">
            <Warehouse className="h-4 w-4 text-blue-400" /> Regional Supplier Inventory Hubs
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            {snapshot.suppliers.length} Active Hubs
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#090D16] text-[10px] font-mono uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5">Hub</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Water (L)</th>
                <th className="px-3 py-2.5">Medical Kits</th>
                <th className="px-3 py-2.5">Food Rations</th>
                <th className="px-3 py-2.5">Shelter Kits</th>
                <th className="px-3 py-2.5">Fuel (L)</th>
                <th className="px-3 py-2.5">Lead Time</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {snapshot.suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-800/35">
                  <td className="px-4 py-2.5 font-sans font-semibold text-slate-100">
                    <span className="font-mono text-blue-400 mr-1.5">{s.code}</span>
                    {s.name}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-slate-400">{s.type}</td>
                  <td className="px-3 py-2.5 text-cyan-300">{s.waterStock.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-rose-300">{s.medicalStock}</td>
                  <td className="px-3 py-2.5 text-emerald-300">{s.foodStock.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-amber-300">{s.shelterStock}</td>
                  <td className="px-3 py-2.5 text-slate-300">{s.fuelStock.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-slate-300">{s.leadTimeMin}m</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[10px] border",
                        s.status === "OPERATIONAL"
                          ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                          : "bg-amber-500/15 text-amber-400 border-amber-500/30"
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

      {/* Shelter Deficits Matrix */}
      <div className="rounded-xl border border-slate-800 bg-[#0F1623]/95 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between bg-[#0B111E]">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
            Shelter & Hospital Deficit Matrix (One-Click Dispatch)
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            Remaining unmet demand per zone
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#090D16] text-[10px] font-mono uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5">Relief Zone</th>
                <th className="px-3 py-2.5">Urgency</th>
                <th className="px-3 py-2.5">Water Deficit</th>
                <th className="px-3 py-2.5">Medical Deficit</th>
                <th className="px-3 py-2.5">Food Deficit</th>
                <th className="px-3 py-2.5">Shelter Deficit</th>
                <th className="px-3 py-2.5">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {snapshot.reliefZones.map((z) => {
                const wDef = Math.max(0, z.waterNeed - z.waterDelivered);
                const mDef = Math.max(0, z.medicalNeed - z.medicalDelivered);
                const fDef = Math.max(0, z.foodNeed - z.foodDelivered);
                const sDef = Math.max(0, z.shelterNeed - z.shelterDelivered);
                const topRes: { res: ResourceType; val: number } =
                  mDef > 10
                    ? { res: "MEDICAL", val: mDef }
                    : wDef >= fDef
                    ? { res: "WATER", val: wDef }
                    : { res: "FOOD", val: fDef };

                return (
                  <tr key={z.id} className="hover:bg-slate-800/35">
                    <td className="px-4 py-2.5 font-sans font-semibold text-slate-100">
                      <span className="font-mono text-amber-400 mr-1.5">{z.code}</span>
                      {z.name}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded text-[10px] border",
                          z.urgency === "CRITICAL"
                            ? "bg-rose-500/15 text-rose-400 border-rose-500/35"
                            : z.urgency === "HIGH"
                            ? "bg-amber-500/15 text-amber-400 border-amber-500/35"
                            : "bg-emerald-500/15 text-emerald-400 border-emerald-500/35"
                        )}
                      >
                        {z.urgency} · {z.timeToDepletionMin}m
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-cyan-300">{wDef.toLocaleString()} L</td>
                    <td className="px-3 py-2.5 text-rose-300">{mDef} kits</td>
                    <td className="px-3 py-2.5 text-emerald-300">{fDef.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-amber-300">{sDef}</td>
                    <td className="px-3 py-2.5">
                      {topRes.val > 0 ? (
                        <button
                          disabled={busyAction === "dispatch"}
                          onClick={() => quickDispatch(z.id, topRes.res, topRes.val)}
                          className="px-2.5 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-[11px] font-semibold transition"
                        >
                          Dispatch {topRes.res}
                        </button>
                      ) : (
                        <span className="text-emerald-400 text-[11px]">Fulfilled</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
