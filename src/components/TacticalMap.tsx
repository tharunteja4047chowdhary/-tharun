"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Globe2, RotateCcw } from "lucide-react";
import { CommandCenterSnapshot, LatLng } from "@/lib/types";
import { cn } from "@/lib/utils";

interface TacticalMapProps {
  snapshot: CommandCenterSnapshot;
  focusCoord: { lat: number; lng: number; key: number } | null;
  selectedVehicleId: string | null;
  onSelectVehicle: (id: string) => void;
}

const DEFAULT_CENTER: [number, number] = [37.766, -122.435];
const DEFAULT_ZOOM = 12;

function urgencyColor(urgency: string): string {
  switch (urgency) {
    case "CRITICAL":
      return "#EF4444";
    case "HIGH":
      return "#F59E0B";
    case "MODERATE":
      return "#06B6D4";
    default:
      return "#10B981";
  }
}

function vehicleColor(status: string): string {
  switch (status) {
    case "REROUTING":
      return "#F59E0B";
    case "DELIVERED":
      return "#10B981";
    case "DISABLED":
      return "#EF4444";
    case "EN_ROUTE":
      return "#06B6D4";
    default:
      return "#64748B";
  }
}

function vehicleGlyph(type: string): string {
  switch (type) {
    case "MEDICAL_DRONE":
      return "✈";
    case "RESCUE_BOAT":
      return "⚓";
    case "ALL_TERRAIN_4X4":
      return "4x4";
    default:
      return "TRK";
  }
}

export default function TacticalMap({
  snapshot,
  focusCoord,
  selectedVehicleId,
  onSelectVehicle,
}: TacticalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.LayerGroup | null>(null);
  const layersRef = useRef<{
    emergencies: L.LayerGroup;
    floods: L.LayerGroup;
    routes: L.LayerGroup;
    suppliers: L.LayerGroup;
    zones: L.LayerGroup;
    vehicles: L.LayerGroup;
  } | null>(null);

  const lastCenterRef = useRef<string>("");
  const [basemap, setBasemap] = useState<"satellite" | "streets" | "dark">("satellite");

  const [showLayers, setShowLayers] = useState({
    emergencies: true,
    floods: true,
    zones: true,
    suppliers: true,
    vehicles: true,
    routes: true,
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initLat = snapshot.simulation.centerLat || DEFAULT_CENTER[0];
    const initLng = snapshot.simulation.centerLng || DEFAULT_CENTER[1];
    lastCenterRef.current = `${initLat.toFixed(4)},${initLng.toFixed(4)}`;

    const map = L.map(containerRef.current, {
      center: [initLat, initLng],
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: false,
    });

    L.control.zoom({ position: "topleft" }).addTo(map);
    L.control.attribution({ position: "bottomleft", prefix: "Leaflet" }).addTo(map);

    const baseLayer = L.layerGroup().addTo(map);
    baseLayerRef.current = baseLayer;

    const floods = L.layerGroup().addTo(map);
    const emergencies = L.layerGroup().addTo(map);
    const routes = L.layerGroup().addTo(map);
    const suppliers = L.layerGroup().addTo(map);
    const zones = L.layerGroup().addTo(map);
    const vehicles = L.layerGroup().addTo(map);

    mapRef.current = map;
    layersRef.current = {
      emergencies,
      floods,
      routes,
      suppliers,
      zones,
      vehicles,
    };

    return () => {
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      layersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const baseGroup = baseLayerRef.current;
    if (!baseGroup) return;
    baseGroup.clearLayers();

    if (basemap === "satellite") {
      // Real high-resolution satellite imagery + transportation & place labels
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxNativeZoom: 18,
          maxZoom: 19,
          attribution:
            "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
        }
      ).addTo(baseGroup);
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
        {
          maxNativeZoom: 17,
          maxZoom: 19,
          opacity: 0.75,
        }
      ).addTo(baseGroup);
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        {
          maxNativeZoom: 17,
          maxZoom: 19,
          opacity: 0.9,
        }
      ).addTo(baseGroup);
    } else if (basemap === "streets") {
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxNativeZoom: 19,
        maxZoom: 19,
        className: "aegis-osm-dark",
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(baseGroup);
    } else {
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        {
          maxNativeZoom: 16,
          maxZoom: 19,
          attribution: "Tiles &copy; Esri",
        }
      ).addTo(baseGroup);
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        { maxNativeZoom: 16, maxZoom: 19 }
      ).addTo(baseGroup);
    }
  }, [basemap]);

  useEffect(() => {
    if (!mapRef.current) return;
    const key = `${snapshot.simulation.centerLat.toFixed(4)},${snapshot.simulation.centerLng.toFixed(4)}`;
    if (key !== lastCenterRef.current) {
      lastCenterRef.current = key;
      mapRef.current.flyTo(
        [snapshot.simulation.centerLat, snapshot.simulation.centerLng],
        DEFAULT_ZOOM,
        { duration: 0.9 }
      );
    }
  }, [snapshot.simulation.centerLat, snapshot.simulation.centerLng]);

  useEffect(() => {
    if (!focusCoord || !mapRef.current) return;
    mapRef.current.flyTo([focusCoord.lat, focusCoord.lng], 14, {
      duration: 0.65,
    });
  }, [focusCoord]);

  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.emergencies.clearLayers();
    layers.floods.clearLayers();
    layers.routes.clearLayers();
    layers.suppliers.clearLayers();
    layers.zones.clearLayers();
    layers.vehicles.clearLayers();

    // 1. Flood Zones & Structural Emergencies
    for (const h of snapshot.hazards) {
      if (h.polygon.length < 3) continue;
      const isFlood =
        h.type === "FLASH_FLOOD" || h.type === "CYCLONE_SURGE";
      const showPoly = isFlood ? showLayers.floods : showLayers.emergencies;
      const color = h.severity === "CRITICAL" ? "#EF4444" : "#F59E0B";

      if (showPoly) {
        const latlngs: [number, number][] = h.polygon.map((p) => [p.lat, p.lng]);
        const poly = L.polygon(latlngs, {
          color,
          weight: 2,
          dashArray: "6 4",
          fillColor: color,
          fillOpacity: h.severity === "CRITICAL" ? 0.28 : 0.18,
        });
        poly.bindTooltip(
          `<div class="text-xs font-mono">
            <div class="font-bold text-rose-400">${h.code} · ${h.name}</div>
            <div class="text-slate-300 mt-0.5">${h.type} · ${h.severity}</div>
            ${h.waterDepthM > 0 ? `<div class="text-cyan-300">Depth: ${h.waterDepthM}m</div>` : ""}
          </div>`,
          { sticky: true }
        );
        poly.addTo(isFlood ? layers.floods : layers.emergencies);
      }

      if (showLayers.emergencies) {
        const badgeIcon = L.divIcon({
          className: "",
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          html: `<div style="width:28px;height:28px;border-radius:9999px;background:rgba(15,22,35,0.92);border:2px solid ${color};display:flex;align-items:center;justify-content:center;color:${color};font-size:13px;font-weight:700;box-shadow:0 0 16px ${color}80;">⚠</div>`,
        });
        L.marker([h.centerLat, h.centerLng], {
          icon: badgeIcon,
          interactive: false,
        }).addTo(layers.emergencies);
      }
    }

    // 2. Routes
    if (showLayers.routes) {
      for (const v of snapshot.vehicles) {
        if (v.status === "IDLE") continue;
        const isSelected = v.id === selectedVehicleId;

        if (v.rerouteCount > 0 && v.originalRoute.length >= 2) {
          const origCoords: [number, number][] = v.originalRoute.map((p: LatLng) => [
            p.lat,
            p.lng,
          ]);
          const origLine = L.polyline(origCoords, {
            color: "#EF4444",
            weight: isSelected ? 3 : 2,
            opacity: 0.65,
            dashArray: "7 7",
          });
          origLine.bindTooltip(
            `<div class="text-[11px] font-mono text-rose-300">${v.callsign} Compromised Route</div>`,
            { sticky: true }
          );
          origLine.addTo(layers.routes);
        }

        if (v.route.length >= 2) {
          const activeCoords: [number, number][] = v.route.map((p: LatLng) => [
            p.lat,
            p.lng,
          ]);
          const routeColor =
            v.rerouteCount > 0 || v.status === "REROUTING"
              ? "#10B981"
              : "#06B6D4";

          L.polyline(activeCoords, {
            color: routeColor,
            weight: isSelected ? 9 : 6,
            opacity: 0.18,
          }).addTo(layers.routes);

          const safeLine = L.polyline(activeCoords, {
            color: routeColor,
            weight: isSelected ? 3.5 : 2.5,
            opacity: 0.92,
          });
          safeLine.bindTooltip(
            `<div class="text-[11px] font-mono">
              <div class="font-bold text-cyan-300">${v.callsign} · ${v.rerouteCount > 0 ? "AI-Rerouted Detour" : "Active Corridor"}</div>
              <div class="text-slate-300">${v.cargoSummary} · ETA ${v.etaMinutes}m</div>
            </div>`,
            { sticky: true }
          );
          safeLine.addTo(layers.routes);
        }
      }
    }

    // 3. Warehouses / Suppliers
    if (showLayers.suppliers) {
      for (const s of snapshot.suppliers) {
        const icon = L.divIcon({
          className: "",
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          html: `<div style="width:28px;height:28px;border-radius:7px;background:#0F1623;border:2px solid #3B82F6;display:flex;align-items:center;justify-content:center;color:#60A5FA;font-size:11px;font-weight:700;font-family:monospace;box-shadow:0 0 12px rgba(59,130,246,0.45);">W</div>`,
        });

        const marker = L.marker([s.lat, s.lng], { icon });
        marker.bindTooltip(
          `<div class="text-xs font-mono space-y-0.5 min-w-[190px]">
            <div class="font-bold text-blue-400">${s.code} · ${s.name}</div>
            <div class="text-[10px] text-slate-400">${s.type} · Lead ${s.leadTimeMin}m</div>
            <div class="grid grid-cols-2 gap-x-2 pt-1 text-[11px] text-slate-200">
              <span>Water: <b>${s.waterStock.toLocaleString()}L</b></span>
              <span>Med: <b>${s.medicalStock}</b></span>
              <span>Food: <b>${s.foodStock.toLocaleString()}</b></span>
              <span>Fuel: <b>${s.fuelStock.toLocaleString()}L</b></span>
            </div>
          </div>`,
          { direction: "top", offset: [0, -10] }
        );
        marker.addTo(layers.suppliers);
      }
    }

    // 4. Relief Camps / Shelters
    if (showLayers.zones) {
      for (const z of snapshot.reliefZones) {
        const color = urgencyColor(z.urgency);
        const totalNeed =
          z.waterNeed + z.medicalNeed + z.foodNeed + z.shelterNeed + z.fuelNeed;
        const totalDel =
          z.waterDelivered +
          z.medicalDelivered +
          z.foodDelivered +
          z.shelterDelivered +
          z.fuelDelivered;
        const pct = totalNeed > 0 ? Math.min(100, Math.round((totalDel / totalNeed) * 100)) : 100;

        const icon = L.divIcon({
          className: "",
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
            <span class="aegis-pulse-ring" style="position:absolute;inset:2px;border-radius:9999px;border:2px solid ${color};opacity:0.7;"></span>
            <span style="width:15px;height:15px;border-radius:9999px;background:${color};border:2px solid #090D16;box-shadow:0 0 12px ${color};display:flex;align-items:center;justify-content:center;font-size:8px;font-weight:800;color:#090D16;">+</span>
          </div>`,
        });

        const marker = L.marker([z.lat, z.lng], { icon });
        marker.bindTooltip(
          `<div class="text-xs font-mono space-y-1 min-w-[215px]">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-white">${z.code}</span>
              <span style="color:${color}" class="font-bold text-[10px]">${z.urgency} · TTD ${z.timeToDepletionMin}m</span>
            </div>
            <div class="text-slate-300 text-[11px]">${z.name}</div>
            <div class="text-[10px] text-slate-400">Pop: ${z.population} (${z.vulnerableCount} vulnerable)</div>
            <div class="w-full h-1.5 bg-slate-800 rounded overflow-hidden">
              <div style="width:${pct}%;background:${color}" class="h-full"></div>
            </div>
            <div class="text-[10px] text-slate-300 flex justify-between">
              <span>Fulfilled: ${pct}%</span>
              <span>Med Need: ${Math.max(0, z.medicalNeed - z.medicalDelivered)}</span>
            </div>
          </div>`,
          { direction: "top", offset: [0, -10] }
        );
        marker.addTo(layers.zones);
      }
    }

    // 5. Vehicles
    if (showLayers.vehicles) {
      for (const v of snapshot.vehicles) {
        if (v.status === "IDLE") continue;
        const color = vehicleColor(v.status);
        const isSelected = v.id === selectedVehicleId;
        const glyph = vehicleGlyph(v.type);

        const icon = L.divIcon({
          className: "aegis-vehicle-marker",
          iconSize: [74, 38],
          iconAnchor: [37, 19],
          html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
            <div style="padding:2px 7px;border-radius:9999px;background:#090D16;border:${isSelected ? "2px" : "1.5px"} solid ${color};color:#F8FAFC;font-family:monospace;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 0 14px ${color}66;display:flex;align-items:center;gap:4px;">
              <span style="color:${color}">${glyph}</span>
              <span>${v.callsign}</span>
              ${v.etaMinutes > 0 ? `<span style="color:#94A3B8;font-weight:500;">${Math.round(v.etaMinutes)}m</span>` : ""}
            </div>
          </div>`,
        });

        const marker = L.marker([v.lat, v.lng], {
          icon,
          zIndexOffset: isSelected ? 900 : 500,
        });
        marker.on("click", () => onSelectVehicle(v.id));
        marker.bindTooltip(
          `<div class="text-xs font-mono space-y-0.5">
            <div class="font-bold" style="color:${color}">${v.callsign} · ${v.name}</div>
            <div class="text-slate-300">Status: <b>${v.status}</b> | Speed: ${v.speedKmh} km/h</div>
            <div class="text-cyan-300">${v.cargoSummary}</div>
            <div class="text-slate-400">Fuel: ${v.fuelPct}% | Reroutes: ${v.rerouteCount}</div>
          </div>`,
          { direction: "top", offset: [0, -14] }
        );
        marker.addTo(layers.vehicles);
      }
    }
  }, [snapshot, showLayers, selectedVehicleId, onSelectVehicle]);

  const resetView = () => {
    mapRef.current?.flyTo(
      [snapshot.simulation.centerLat, snapshot.simulation.centerLng],
      DEFAULT_ZOOM,
      { duration: 0.6 }
    );
  };

  const layerButtons: Array<{
    key: keyof typeof showLayers;
    label: string;
    dot: string;
  }> = [
    { key: "emergencies", label: "Emergencies", dot: "bg-rose-500" },
    { key: "floods", label: "Flood Zones", dot: "bg-amber-500" },
    { key: "zones", label: "Relief Camps", dot: "bg-emerald-500" },
    { key: "suppliers", label: "Warehouses", dot: "bg-blue-500" },
    { key: "vehicles", label: "Vehicles", dot: "bg-cyan-400" },
    { key: "routes", label: "Routes", dot: "bg-indigo-400" },
  ];

  return (
    <div className="flex flex-col h-full rounded-xl border border-slate-800/90 bg-[#101727] overflow-hidden shadow-xl">
      {/* Regional Logistics & Hazard Map Card Header */}
      <div className="px-4 py-2.5 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-2 bg-[#111828]">
        <div className="flex items-center gap-2.5">
          <Globe2 className="h-4 w-4 text-cyan-400" />
          <span className="text-sm font-semibold text-white">
            Regional Logistics & Hazard Map
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-[10px] font-medium text-amber-300">
            Live Coordinates & Dynamic Routes
          </span>
        </div>

        {/* Colorful Toggle Pills matching screenshot */}
        <div className="flex flex-wrap items-center gap-1.5">
          {layerButtons.map((btn) => (
            <button
              key={btn.key}
              onClick={() =>
                setShowLayers((prev) => ({ ...prev, [btn.key]: !prev[btn.key] }))
              }
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition",
                showLayers[btn.key]
                  ? "bg-[#0B111E] border-slate-700 text-slate-200"
                  : "bg-transparent border-slate-800/60 text-slate-500 opacity-60"
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", btn.dot)} />
              {btn.label}
            </button>
          ))}
          <button
            onClick={resetView}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#0B111E] hover:bg-slate-800 border border-slate-700 text-slate-200 transition"
          >
            <RotateCcw className="h-3 w-3" /> Reset View
          </button>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative flex-1 min-h-[380px] bg-[#070B12]">
        <div ref={containerRef} className="w-full h-full z-0" />

        {/* Basemap Switcher (Bottom-Right) */}
        <div className="absolute bottom-3 right-3 z-[400] flex items-center gap-1 bg-[#0B111E]/90 backdrop-blur-md border border-slate-700/80 rounded-lg p-1 shadow-lg">
          {(
            [
              ["satellite", "Satellite"],
              ["streets", "Streets"],
              ["dark", "Dark Map"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => setBasemap(mode)}
              className={cn(
                "px-2 py-0.5 rounded text-[11px] font-medium transition",
                basemap === mode
                  ? "bg-indigo-500/25 text-indigo-200 border border-indigo-400/40"
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
