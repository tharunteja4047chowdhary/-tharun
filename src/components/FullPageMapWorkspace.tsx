"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import L from "leaflet";
import {
  ArrowLeft,
  CloudRain,
  Compass,
  Crosshair,
  Droplets,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Navigation,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Route,
  Search,
  Send,
  Wind,
  X,
} from "lucide-react";
import { LiveWeatherResponse } from "@/app/api/weather/route";
import { CommandCenterSnapshot, LatLng, ResourceType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface FullPageMapWorkspaceProps {
  snapshot: CommandCenterSnapshot;
  busyAction: string | null;
  locationError: string | null;
  onUseGpsLocation: () => void;
  onSearchLocation: (query: string) => void;
  onCreateManualDispatch: (params: {
    supplierId: string;
    reliefZoneId: string;
    resourceType: ResourceType;
    quantity: number;
  }) => Promise<unknown>;
}

interface RoutePlanResult {
  originName: string;
  destinationName: string;
  vehicleType: string;
  primaryRoute: {
    waypoints: LatLng[];
    distanceKm: number;
    etaMinutes: number;
    avoidedHazards: Array<{
      id: string;
      code: string;
      name: string;
      type: string;
      severity: string;
    }>;
  };
  alternativeRoute: {
    waypoints: LatLng[];
    distanceKm: number;
    etaMinutes: number;
    note: string;
  };
  directBaseline: {
    waypoints: LatLng[];
    distanceKm: number;
    etaMinutes: number;
    blocked: boolean;
  };
}

interface SelectedMarkerInfo {
  category: string;
  title: string;
  subtitle: string;
  status: string;
  severity?: string;
  lat: number;
  lng: number;
  details: Array<{ label: string; value: string }>;
}

const INDIA_CENTER: [number, number] = [20.5937, 78.9629];

export default function FullPageMapWorkspace({
  snapshot,
  busyAction,
  locationError,
  onUseGpsLocation,
  onSearchLocation,
  onCreateManualDispatch,
}: FullPageMapWorkspaceProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.LayerGroup | null>(null);
  const layersRef = useRef<{
    floods: L.LayerGroup;
    emergencies: L.LayerGroup;
    routes: L.LayerGroup;
    plannedRoutes: L.LayerGroup;
    warehouses: L.LayerGroup;
    hospitals: L.LayerGroup;
    shelters: L.LayerGroup;
    camps: L.LayerGroup;
    vehicles: L.LayerGroup;
    clusters: L.LayerGroup;
    weather: L.LayerGroup;
  } | null>(null);

  const [mapView, setMapView] = useState<"hybrid" | "satellite" | "street">("hybrid");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [panelTab, setPanelTab] = useState<"layers" | "route" | "weather">("layers");
  const [searchQuery, setSearchQuery] = useState("");
  const [cursorCoord, setCursorCoord] = useState<{ lat: number; lng: number }>({
    lat: snapshot.simulation.centerLat,
    lng: snapshot.simulation.centerLng,
  });
  const [currentZoom, setCurrentZoom] = useState(12);
  const [selectedInfo, setSelectedInfo] = useState<SelectedMarkerInfo | null>(null);

  const [layersVisible, setLayersVisible] = useState({
    emergencies: true,
    floods: true,
    camps: true,
    hospitals: true,
    shelters: true,
    warehouses: true,
    vehicles: true,
    routes: true,
    weather: true,
    clustering: true,
  });

  // Smart Route Planner state
  const [routeOriginId, setRouteOriginId] = useState(
    snapshot.suppliers[0]?.id ?? ""
  );
  const [routeDestId, setRouteDestId] = useState(
    snapshot.reliefZones[0]?.id ?? ""
  );
  const [routeVehicleType, setRouteVehicleType] = useState("HEAVY_TRUCK");
  const [routePlan, setRoutePlan] = useState<RoutePlanResult | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);

  // Real Weather & Flood monitoring state
  const [weatherData, setWeatherData] = useState<LiveWeatherResponse | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const lastTheaterRef = useRef("");

  // Sync route planner dropdown IDs if scenario/location resets
  useEffect(() => {
    if (
      !snapshot.suppliers.some((s) => s.id === routeOriginId) &&
      snapshot.suppliers[0]
    ) {
      setRouteOriginId(snapshot.suppliers[0].id);
    }
    if (
      !snapshot.reliefZones.some((z) => z.id === routeDestId) &&
      snapshot.reliefZones[0]
    ) {
      setRouteDestId(snapshot.reliefZones[0].id);
    }
  }, [snapshot.suppliers, snapshot.reliefZones, routeOriginId, routeDestId]);

  // Fetch live Open-Meteo weather & river discharge for active coordinates
  const fetchWeather = useCallback(async (lat: number, lng: number) => {
    setWeatherLoading(true);
    try {
      const res = await fetch(`/api/weather?lat=${lat}&lng=${lng}`);
      if (res.ok) {
        const data = (await res.json()) as LiveWeatherResponse;
        setWeatherData(data);
      }
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWeather(snapshot.simulation.centerLat, snapshot.simulation.centerLng);
  }, [
    snapshot.simulation.centerLat,
    snapshot.simulation.centerLng,
    fetchWeather,
  ]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const initLat = snapshot.simulation.centerLat || INDIA_CENTER[0];
    const initLng = snapshot.simulation.centerLng || INDIA_CENTER[1];
    lastTheaterRef.current = `${initLat.toFixed(4)},${initLng.toFixed(4)}`;

    const map = L.map(mapContainerRef.current, {
      center: [initLat, initLng],
      zoom: 12,
      zoomControl: false,
      attributionControl: false,
    });

    L.control.zoom({ position: "topleft" }).addTo(map);
    L.control.attribution({ position: "bottomleft", prefix: "Leaflet" }).addTo(map);

    const baseLayer = L.layerGroup().addTo(map);
    baseLayerRef.current = baseLayer;

    const weather = L.layerGroup().addTo(map);
    const floods = L.layerGroup().addTo(map);
    const emergencies = L.layerGroup().addTo(map);
    const routes = L.layerGroup().addTo(map);
    const plannedRoutes = L.layerGroup().addTo(map);
    const warehouses = L.layerGroup().addTo(map);
    const hospitals = L.layerGroup().addTo(map);
    const shelters = L.layerGroup().addTo(map);
    const camps = L.layerGroup().addTo(map);
    const vehicles = L.layerGroup().addTo(map);
    const clusters = L.layerGroup().addTo(map);

    map.on("mousemove", (e: L.LeafletMouseEvent) => {
      setCursorCoord({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    map.on("zoomend", () => {
      setCurrentZoom(map.getZoom());
    });

    mapRef.current = map;
    layersRef.current = {
      floods,
      emergencies,
      routes,
      plannedRoutes,
      warehouses,
      hospitals,
      shelters,
      camps,
      vehicles,
      clusters,
      weather,
    };

    return () => {
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Fly smoothly when theater location changes
  useEffect(() => {
    if (!mapRef.current) return;
    const key = `${snapshot.simulation.centerLat.toFixed(4)},${snapshot.simulation.centerLng.toFixed(4)}`;
    if (key !== lastTheaterRef.current) {
      lastTheaterRef.current = key;
      mapRef.current.flyTo(
        [snapshot.simulation.centerLat, snapshot.simulation.centerLng],
        12,
        { duration: 0.9 }
      );
    }
  }, [snapshot.simulation.centerLat, snapshot.simulation.centerLng]);

  // Switch between Hybrid, Satellite, and Street views
  useEffect(() => {
    const baseGroup = baseLayerRef.current;
    if (!baseGroup) return;
    baseGroup.clearLayers();

    if (mapView === "hybrid") {
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxNativeZoom: 18,
          maxZoom: 19,
          attribution:
            "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, GIS User Community",
        }
      ).addTo(baseGroup);
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
        { maxNativeZoom: 17, maxZoom: 19, opacity: 0.8 }
      ).addTo(baseGroup);
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        { maxNativeZoom: 17, maxZoom: 19, opacity: 0.9 }
      ).addTo(baseGroup);
    } else if (mapView === "satellite") {
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxNativeZoom: 18,
          maxZoom: 19,
          attribution:
            "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
        }
      ).addTo(baseGroup);
    } else {
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxNativeZoom: 19,
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(baseGroup);
    }
  }, [mapView]);

  // Render map markers, polygons, routes, weather & optional clustering
  useEffect(() => {
    const layers = layersRef.current;
    const map = mapRef.current;
    if (!layers || !map) return;

    Object.values(layers).forEach((grp) => grp.clearLayers());

    // 1. Weather overlay ring (explicitly tagged Live API vs Offline)
    if (layersVisible.weather && weatherData?.available) {
      const color =
        weatherData.floodWarningLevel === "HIGH"
          ? "#EF4444"
          : weatherData.floodWarningLevel === "ELEVATED"
          ? "#F59E0B"
          : "#38BDF8";
      const circle = L.circle(
        [snapshot.simulation.centerLat, snapshot.simulation.centerLng],
        {
          radius: 4200,
          color,
          weight: 1.5,
          dashArray: "4 6",
          fillColor: color,
          fillOpacity: 0.06,
        }
      );
      circle.bindTooltip(
        `<div class="text-xs font-mono">
          <div class="font-bold text-cyan-300">LIVE WEATHER RADAR (${weatherData.source})</div>
          <div>${weatherData.weatherSummary} · ${weatherData.temperatureC}°C · Wind ${weatherData.windSpeedKmh} km/h</div>
          <div>Precip: ${weatherData.precipitationMm} mm · Flood Risk: <b>${weatherData.floodWarningLevel}</b></div>
        </div>`,
        { sticky: true }
      );
      circle.addTo(layers.weather);
    }

    // 2. Flood Zones & Emergency Hazard Polygons
    for (const h of snapshot.hazards) {
      const isFlood = h.type === "FLASH_FLOOD" || h.type === "CYCLONE_SURGE";
      const color = h.severity === "CRITICAL" ? "#EF4444" : "#F59E0B";

      if ((isFlood && layersVisible.floods) || (!isFlood && layersVisible.emergencies)) {
        if (h.polygon.length >= 3) {
          const poly = L.polygon(
            h.polygon.map((p) => [p.lat, p.lng] as [number, number]),
            {
              color,
              weight: 2,
              dashArray: "6 4",
              fillColor: color,
              fillOpacity: h.severity === "CRITICAL" ? 0.3 : 0.2,
            }
          );
          poly.bindPopup(
            `<div class="text-xs font-mono space-y-1">
              <div class="font-bold text-rose-400">${h.code} · ${h.name}</div>
              <div>Type: ${h.type} | Severity: <b>${h.severity}</b></div>
              ${h.waterDepthM > 0 ? `<div>Simulated Flood Depth: ${h.waterDepthM}m</div>` : ""}
              <div class="text-amber-300 text-[10px]">Source: Simulated Hazard Layer</div>
            </div>`
          );
          poly.addTo(isFlood ? layers.floods : layers.emergencies);
        }
      }

      if (layersVisible.emergencies) {
        const icon = L.divIcon({
          className: "",
          iconSize: [30, 30],
          iconAnchor: [15, 15],
          html: `<div style="width:30px;height:30px;border-radius:9999px;background:rgba(11,17,30,0.94);border:2px solid ${color};display:flex;align-items:center;justify-content:center;color:${color};font-size:14px;font-weight:800;box-shadow:0 0 18px ${color}99;">!</div>`,
        });
        const marker = L.marker([h.centerLat, h.centerLng], { icon });
        marker.on("click", () => {
          setSelectedInfo({
            category: h.severity === "CRITICAL" ? "Critical Emergency" : "Emergency Hazard",
            title: `${h.code} · ${h.name}`,
            subtitle: `${h.type.replace(/_/g, " ")} (Simulated Layer)`,
            status: h.active ? "ACTIVE" : "RESOLVED",
            severity: h.severity,
            lat: h.centerLat,
            lng: h.centerLng,
            details: [
              { label: "Detected By", value: h.detectedBy },
              { label: "Radius", value: `${h.radiusMeters} m` },
              { label: "Flood Depth", value: h.waterDepthM > 0 ? `${h.waterDepthM} m` : "N/A" },
            ],
          });
        });
        marker.addTo(layers.emergencies);
      }
    }

    // 3. Active Fleet Routes
    if (layersVisible.routes) {
      for (const v of snapshot.vehicles) {
        if (v.status === "IDLE") continue;
        if (v.rerouteCount > 0 && v.originalRoute.length >= 2) {
          L.polyline(
            v.originalRoute.map((p) => [p.lat, p.lng] as [number, number]),
            { color: "#EF4444", weight: 2.5, opacity: 0.7, dashArray: "6 6" }
          ).addTo(layers.routes);
        }
        if (v.route.length >= 2) {
          const color = v.rerouteCount > 0 ? "#10B981" : "#06B6D4";
          L.polyline(
            v.route.map((p) => [p.lat, p.lng] as [number, number]),
            { color, weight: 3, opacity: 0.92 }
          ).addTo(layers.routes);
        }
      }
    }

    // 4. Smart Route Planner Overlay
    if (routePlan) {
      if (routePlan.directBaseline.blocked && routePlan.directBaseline.waypoints.length >= 2) {
        L.polyline(
          routePlan.directBaseline.waypoints.map((p) => [p.lat, p.lng] as [number, number]),
          { color: "#EF4444", weight: 3, dashArray: "8 6", opacity: 0.8 }
        )
          .bindTooltip("Blocked Shortest Baseline (Hazard Intersection)")
          .addTo(layers.plannedRoutes);
      }
      if (routePlan.alternativeRoute.waypoints.length >= 2) {
        L.polyline(
          routePlan.alternativeRoute.waypoints.map((p) => [p.lat, p.lng] as [number, number]),
          { color: "#F59E0B", weight: 3, dashArray: "4 6", opacity: 0.85 }
        )
          .bindTooltip(`Alternative Route (${routePlan.alternativeRoute.distanceKm} km, ${routePlan.alternativeRoute.etaMinutes}m)`)
          .addTo(layers.plannedRoutes);
      }
      if (routePlan.primaryRoute.waypoints.length >= 2) {
        L.polyline(
          routePlan.primaryRoute.waypoints.map((p) => [p.lat, p.lng] as [number, number]),
          { color: "#38BDF8", weight: 5, opacity: 0.95 }
        )
          .bindTooltip(`Recommended Safe Route (${routePlan.primaryRoute.distanceKm} km, ${routePlan.primaryRoute.etaMinutes}m)`)
          .addTo(layers.plannedRoutes);
      }
    }

    // Marker clustering at low zoom (<= 11) when enabled
    const useClustering = layersVisible.clustering && currentZoom <= 11;
    if (useClustering) {
      const allPts: Array<{ lat: number; lng: number; label: string }> = [
        ...(layersVisible.warehouses
          ? snapshot.suppliers.map((s) => ({ lat: s.lat, lng: s.lng, label: s.name }))
          : []),
        ...snapshot.reliefZones.map((z) => ({ lat: z.lat, lng: z.lng, label: z.name })),
      ];
      const cellDeg = Math.max(0.02, 0.25 / Math.pow(2, Math.max(0, currentZoom - 8)));
      const buckets = new Map<string, typeof allPts>();
      for (const p of allPts) {
        const key = `${Math.floor(p.lat / cellDeg)},${Math.floor(p.lng / cellDeg)}`;
        const arr = buckets.get(key) ?? [];
        arr.push(p);
        buckets.set(key, arr);
      }
      for (const pts of Array.from(buckets.values())) {
        const avgLat = pts.reduce((a, b) => a + b.lat, 0) / pts.length;
        const avgLng = pts.reduce((a, b) => a + b.lng, 0) / pts.length;
        const icon = L.divIcon({
          className: "",
          iconSize: [38, 38],
          iconAnchor: [19, 19],
          html: `<div style="width:38px;height:38px;border-radius:9999px;background:rgba(79,70,229,0.92);border:2px solid #93C5FD;color:#fff;font-family:monospace;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 18px rgba(79,70,229,0.65);">${pts.length}</div>`,
        });
        const m = L.marker([avgLat, avgLng], { icon });
        m.on("click", () => map.flyTo([avgLat, avgLng], Math.min(14, currentZoom + 3)));
        m.bindTooltip(`${pts.length} emergency logistics nodes (click to zoom)`);
        m.addTo(layers.clusters);
      }
    } else {
      // 5. Warehouses / Suppliers
      if (layersVisible.warehouses) {
        for (const s of snapshot.suppliers) {
          const icon = L.divIcon({
            className: "",
            iconSize: [28, 28],
            iconAnchor: [14, 14],
            html: `<div style="width:28px;height:28px;border-radius:7px;background:#0B111E;border:2px solid #3B82F6;color:#60A5FA;font-family:monospace;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px rgba(59,130,246,0.5);">W</div>`,
          });
          const m = L.marker([s.lat, s.lng], { icon });
          m.bindPopup(
            `<div class="text-xs font-mono space-y-1">
              <div class="font-bold text-blue-400">${s.code} · ${s.name}</div>
              <div>Type: ${s.type} | Status: ${s.status}</div>
              <div>Water: ${s.waterStock}L | Med: ${s.medicalStock} | Food: ${s.foodStock}</div>
            </div>`
          );
          m.on("click", () => {
            setSelectedInfo({
              category: "Warehouse / Supplier",
              title: `${s.code} · ${s.name}`,
              subtitle: s.type.replace(/_/g, " "),
              status: s.status,
              lat: s.lat,
              lng: s.lng,
              details: [
                { label: "Water Stock", value: `${s.waterStock.toLocaleString()} L` },
                { label: "Medical Kits", value: `${s.medicalStock} kits` },
                { label: "Food Rations", value: `${s.foodStock.toLocaleString()}` },
                { label: "Fuel Reserve", value: `${s.fuelStock.toLocaleString()} L` },
                { label: "Lead Time", value: `${s.leadTimeMin} min` },
              ],
            });
          });
          m.addTo(layers.warehouses);
        }
      }

      // 6. Hospitals, Shelters, Relief Camps (distinct icons & colors)
      for (const z of snapshot.reliefZones) {
        const isHospital = z.type === "HOSPITAL";
        const isCamp = z.type === "EVAC_CAMP";
        if (isHospital && !layersVisible.hospitals) continue;
        if (isCamp && !layersVisible.camps) continue;
        if (!isHospital && !isCamp && !layersVisible.shelters) continue;

        const color = isHospital ? "#EC4899" : isCamp ? "#06B6D4" : "#10B981";
        const badge = isHospital ? "H" : isCamp ? "C" : "S";
        const icon = L.divIcon({
          className: "",
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0B111E;border:2px solid ${color};color:${color};font-family:monospace;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 0 14px ${color}66;">${badge}</div>`,
        });
        const m = L.marker([z.lat, z.lng], { icon });
        m.bindPopup(
          `<div class="text-xs font-mono space-y-1">
            <div class="font-bold" style="color:${color}">${z.code} · ${z.name}</div>
            <div>Category: ${z.type} | Severity: <b>${z.urgency}</b></div>
            <div>Pop: ${z.population} (${z.vulnerableCount} vulnerable)</div>
            <div>TTD: ${z.timeToDepletionMin}m | Med Need: ${Math.max(0, z.medicalNeed - z.medicalDelivered)}</div>
          </div>`
        );
        m.on("click", () => {
          setSelectedInfo({
            category: z.type.replace(/_/g, " "),
            title: `${z.code} · ${z.name}`,
            subtitle: `Population ${z.population} (${z.vulnerableCount} vulnerable)`,
            status: `TTD ${z.timeToDepletionMin}m`,
            severity: z.urgency,
            lat: z.lat,
            lng: z.lng,
            details: [
              { label: "Water Deficit", value: `${Math.max(0, z.waterNeed - z.waterDelivered)} L` },
              { label: "Medical Deficit", value: `${Math.max(0, z.medicalNeed - z.medicalDelivered)} kits` },
              { label: "Food Deficit", value: `${Math.max(0, z.foodNeed - z.foodDelivered)}` },
              { label: "Shelter Deficit", value: `${Math.max(0, z.shelterNeed - z.shelterDelivered)} kits` },
            ],
          });
        });
        m.addTo(isHospital ? layers.hospitals : isCamp ? layers.camps : layers.shelters);
      }
    }

    // 7. GPS Fleet Vehicles
    if (layersVisible.vehicles) {
      for (const v of snapshot.vehicles) {
        if (v.status === "IDLE") continue;
        const color =
          v.status === "REROUTING"
            ? "#F59E0B"
            : v.status === "DISABLED"
            ? "#EF4444"
            : "#06B6D4";
        const glyph =
          v.type === "MEDICAL_DRONE"
            ? "✈"
            : v.type === "RESCUE_BOAT"
            ? "⚓"
            : v.type === "ALL_TERRAIN_4X4"
            ? "4x4"
            : "TRK";

        const icon = L.divIcon({
          className: "aegis-vehicle-marker",
          iconSize: [76, 32],
          iconAnchor: [38, 16],
          html: `<div style="padding:2px 7px;border-radius:9999px;background:#090D16;border:2px solid ${color};color:#fff;font-family:monospace;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 0 14px ${color}88;display:inline-flex;align-items:center;gap:4px;">
            <span style="color:${color}">${glyph}</span>
            <span>${v.callsign}</span>
            ${v.etaMinutes > 0 ? `<span style="color:#94A3B8;">${Math.round(v.etaMinutes)}m</span>` : ""}
          </div>`,
        });
        const m = L.marker([v.lat, v.lng], { icon, zIndexOffset: 800 });
        const progressPct =
          v.route.length > 1
            ? Math.min(100, Math.round(((v.waypointIndex + v.segmentProgress) / (v.route.length - 1)) * 100))
            : 0;
        m.bindPopup(
          `<div class="text-xs font-mono space-y-1">
            <div class="font-bold" style="color:${color}">${v.callsign} · ${v.name}</div>
            <div>Status: <b>${v.status}</b> | Progress: ${progressPct}%</div>
            <div>Cargo: ${v.cargoSummary}</div>
            <div>Driver: ${v.driverName} | ETA: ${v.etaMinutes}m</div>
          </div>`
        );
        m.on("click", () => {
          setSelectedInfo({
            category: `Vehicle (${v.type.replace(/_/g, " ")})`,
            title: `${v.callsign} · ${v.name}`,
            subtitle: `Operator: ${v.driverName}`,
            status: v.status,
            lat: v.lat,
            lng: v.lng,
            details: [
              { label: "Cargo / Assignment", value: v.cargoSummary },
              { label: "Speed", value: `${v.speedKmh} km/h` },
              { label: "Fuel", value: `${v.fuelPct}%` },
              { label: "ETA", value: `${v.etaMinutes} min` },
              { label: "Route Progress", value: `${progressPct}%` },
              { label: "AI Reroutes", value: `${v.rerouteCount}` },
            ],
          });
        });
        m.addTo(layers.vehicles);
      }
    }
  }, [snapshot, layersVisible, currentZoom, routePlan, weatherData]);

  const toggleFullscreen = async () => {
    if (!rootRef.current) return;
    if (!document.fullscreenElement) {
      await rootRef.current.requestFullscreen().catch(() => undefined);
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => undefined);
      setIsFullscreen(false);
    }
  };

  const resetView = () => {
    mapRef.current?.flyTo(
      [snapshot.simulation.centerLat, snapshot.simulation.centerLng],
      12,
      { duration: 0.7 }
    );
  };

  const focusIndiaOverview = () => {
    mapRef.current?.flyTo(INDIA_CENTER, 5, { duration: 0.8 });
  };

  const handleCalculateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setRouteBusy(true);
    try {
      const res = await fetch("/api/route-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startId: routeOriginId,
          destinationId: routeDestId,
          vehicleType: routeVehicleType,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as RoutePlanResult;
        setRoutePlan(data);
      }
    } finally {
      setRouteBusy(false);
    }
  };

  const allOrigins = useMemo(
    () => [
      ...snapshot.suppliers.map((s) => ({ id: s.id, label: `${s.code} · ${s.name}` })),
      ...snapshot.reliefZones.map((z) => ({ id: z.id, label: `${z.code} · ${z.name}` })),
    ],
    [snapshot.suppliers, snapshot.reliefZones]
  );

  return (
    <div
      ref={rootRef}
      className="flex flex-col flex-1 h-full min-h-0 bg-[#090D16] text-slate-100 overflow-hidden"
    >
      {/* DEDICATED MAP TOP BAR */}
      <header className="h-14 border-b border-slate-800 bg-[#0D1322] px-4 flex items-center justify-between gap-3 shrink-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151E33] hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 transition shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Back to Dashboard</span>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <MapIcon className="h-4 w-4 text-cyan-400" />
            <h1 className="text-sm font-bold tracking-wide text-white">MAP</h1>
            <span className="hidden md:inline text-xs font-mono text-slate-400">
              · {snapshot.simulation.locationName}
            </span>
          </div>

          <button
            onClick={() => setLeftPanelOpen((v) => !v)}
            className="p-1.5 rounded-lg bg-[#151E33] hover:bg-slate-800 border border-slate-700/70 text-slate-300"
            title="Toggle Map Controls Panel"
          >
            {leftPanelOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Center/Right: Map View Selector + Location Search + Controls */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {/* 3 Explicit Views: Hybrid / Satellite / Street */}
          <div className="flex items-center bg-[#090D16] border border-slate-800 rounded-lg p-0.5 shrink-0">
            {(
              [
                ["hybrid", "Hybrid"],
                ["satellite", "Satellite"],
                ["street", "Street"],
              ] as const
            ).map(([view, label]) => (
              <button
                key={view}
                onClick={() => setMapView(view)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-medium transition",
                  mapView === view
                    ? "bg-indigo-500 text-white"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Location Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (searchQuery.trim()) {
                onSearchLocation(searchQuery.trim());
                setSearchQuery("");
              }
            }}
            className="flex items-center gap-1 shrink-0"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city / coords..."
              className="w-36 sm:w-44 bg-[#090D16] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={busyAction === "location"}
              className="p-1.5 rounded-lg bg-[#151E33] hover:bg-slate-800 border border-slate-700 text-slate-200"
              title="Search Location"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </form>

          <button
            onClick={onUseGpsLocation}
            disabled={busyAction === "location"}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 text-xs font-medium shrink-0"
            title="Use My GPS"
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">GPS</span>
          </button>

          <button
            onClick={focusIndiaOverview}
            className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#151E33] hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 shrink-0"
          >
            India
          </button>

          <button
            onClick={resetView}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#151E33] hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 shrink-0"
            title="Reset Map View"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Reset View</span>
          </button>

          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-[#151E33] hover:bg-slate-800 border border-slate-700 text-slate-200 shrink-0"
            title="Full-Screen Map"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {locationError && (
        <div className="bg-rose-950/60 border-b border-rose-500/40 px-4 py-1 text-xs text-rose-300">
          {locationError}
        </div>
      )}

      {/* BODY: LEFT MAP PANEL + FULL-SIZE MAIN MAP + OPTIONAL RIGHT INSPECTOR */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* LEFT MAP PANEL */}
        {leftPanelOpen && (
          <aside className="w-[300px] shrink-0 bg-[#0D1322] border-r border-slate-800 flex flex-col h-full overflow-hidden z-20">
            {/* Panel Tabs */}
            <div className="grid grid-cols-3 gap-1 p-2 border-b border-slate-800 bg-[#0B111E]">
              <button
                onClick={() => setPanelTab("layers")}
                className={cn(
                  "flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition",
                  panelTab === "layers"
                    ? "bg-indigo-500 text-white"
                    : "text-slate-400 hover:text-white"
                )}
              >
                <Layers className="h-3.5 w-3.5" /> Layers
              </button>
              <button
                onClick={() => setPanelTab("route")}
                className={cn(
                  "flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition",
                  panelTab === "route"
                    ? "bg-indigo-500 text-white"
                    : "text-slate-400 hover:text-white"
                )}
              >
                <Route className="h-3.5 w-3.5" /> Route AI
              </button>
              <button
                onClick={() => setPanelTab("weather")}
                className={cn(
                  "flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition",
                  panelTab === "weather"
                    ? "bg-indigo-500 text-white"
                    : "text-slate-400 hover:text-white"
                )}
              >
                <CloudRain className="h-3.5 w-3.5" /> Weather
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {panelTab === "layers" && (
                <>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                      Emergency & Logistics Layers
                    </div>
                    {(
                      [
                        ["emergencies", "Emergencies", "bg-rose-500"],
                        ["floods", "Flood Zones (Simulated)", "bg-amber-500"],
                        ["hospitals", "Hospitals", "bg-pink-500"],
                        ["shelters", "Shelters", "bg-emerald-500"],
                        ["camps", "Relief Camps", "bg-cyan-400"],
                        ["warehouses", "Warehouses / Hubs", "bg-blue-500"],
                        ["vehicles", "Emergency Vehicles (GPS)", "bg-sky-400"],
                        ["routes", "Active Safe & Detour Routes", "bg-indigo-400"],
                        ["weather", "Live Weather Radar Overlay", "bg-teal-400"],
                        ["clustering", "Zoom Marker Clustering", "bg-purple-400"],
                      ] as const
                    ).map(([key, label, dot]) => (
                      <label
                        key={key}
                        className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#111828] px-3 py-2 cursor-pointer hover:border-slate-700"
                      >
                        <span className="flex items-center gap-2 text-xs text-slate-200">
                          <span className={cn("h-2.5 w-2.5 rounded-full", dot)} />
                          {label}
                        </span>
                        <input
                          type="checkbox"
                          checked={layersVisible[key]}
                          onChange={() =>
                            setLayersVisible((prev) => ({
                              ...prev,
                              [key]: !prev[key],
                            }))
                          }
                          className="accent-indigo-500"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Map Legend */}
                  <div className="rounded-xl border border-slate-800 bg-[#111828] p-3 space-y-2 text-[11px]">
                    <div className="font-mono uppercase text-slate-400 text-[10px]">
                      Symbol Legend
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-full bg-rose-500 inline-block" /> Critical
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-full bg-pink-500 inline-block" /> Hospital (H)
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-full bg-emerald-500 inline-block" /> Shelter (S)
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-full bg-cyan-400 inline-block" /> Camp (C)
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded bg-blue-500 inline-block" /> Warehouse (W)
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-0.5 w-4 bg-emerald-400 inline-block" /> Detour
                      </span>
                    </div>
                  </div>
                </>
              )}

              {panelTab === "route" && (
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Compass className="h-4 w-4 text-cyan-400" />
                    Smart Emergency Route Planner
                  </div>
                  <form onSubmit={handleCalculateRoute} className="space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                        Starting Location
                      </label>
                      <select
                        value={routeOriginId}
                        onChange={(e) => setRouteOriginId(e.target.value)}
                        className="w-full bg-[#090D16] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                      >
                        {allOrigins.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                        Destination
                      </label>
                      <select
                        value={routeDestId}
                        onChange={(e) => setRouteDestId(e.target.value)}
                        className="w-full bg-[#090D16] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                      >
                        {allOrigins.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                        Vehicle Type
                      </label>
                      <select
                        value={routeVehicleType}
                        onChange={(e) => setRouteVehicleType(e.target.value)}
                        className="w-full bg-[#090D16] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                      >
                        <option value="HEAVY_TRUCK">Heavy Truck</option>
                        <option value="ALL_TERRAIN_4X4">All-Terrain 4x4</option>
                        <option value="MEDICAL_DRONE">Medical Drone</option>
                        <option value="RESCUE_BOAT">Rescue Boat</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={routeBusy}
                      className="w-full py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white transition"
                    >
                      {routeBusy ? "Computing Safe Corridor..." : "Calculate Safe Route"}
                    </button>
                  </form>

                  {routePlan && (
                    <div className="rounded-xl border border-cyan-500/35 bg-[#111828] p-3 space-y-2 text-xs">
                      <div className="font-semibold text-cyan-300">
                        Recommended Safe Route
                      </div>
                      <div className="font-mono text-[11px] text-slate-200">
                        Distance: <b>{routePlan.primaryRoute.distanceKm} km</b> · ETA{" "}
                        <b>{routePlan.primaryRoute.etaMinutes} min</b>
                      </div>
                      {routePlan.primaryRoute.avoidedHazards.length > 0 && (
                        <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded p-2">
                          Avoided {routePlan.primaryRoute.avoidedHazards.length} hazard(s):{" "}
                          {routePlan.primaryRoute.avoidedHazards
                            .map((h) => h.name)
                            .join(", ")}
                        </div>
                      )}
                      <div className="text-[11px] text-amber-300 pt-1 border-t border-slate-800">
                        Alternative ({routePlan.alternativeRoute.note}):{" "}
                        {routePlan.alternativeRoute.distanceKm} km ·{" "}
                        {routePlan.alternativeRoute.etaMinutes} min
                      </div>
                      {snapshot.suppliers.some((s) => s.id === routeOriginId) &&
                        snapshot.reliefZones.some((z) => z.id === routeDestId) && (
                          <button
                            onClick={() =>
                              onCreateManualDispatch({
                                supplierId: routeOriginId,
                                reliefZoneId: routeDestId,
                                resourceType: "WATER",
                                quantity: 500,
                              })
                            }
                            className="w-full mt-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold"
                          >
                            <Send className="h-3.5 w-3.5" /> Authorize Dispatch on Route
                          </button>
                        )}
                    </div>
                  )}
                </div>
              )}

              {panelTab === "weather" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      Weather & Flood Feed
                    </span>
                    <button
                      onClick={() =>
                        fetchWeather(
                          snapshot.simulation.centerLat,
                          snapshot.simulation.centerLng
                        )
                      }
                      className="text-[11px] text-cyan-400 hover:underline"
                    >
                      Refresh
                    </button>
                  </div>

                  {weatherLoading ? (
                    <div className="text-xs text-slate-400">
                      Fetching meteorological telemetry...
                    </div>
                  ) : weatherData?.available ? (
                    <div className="rounded-xl border border-cyan-500/30 bg-[#111828] p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono text-emerald-300">
                          LIVE API DATA
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {weatherData.floodWarningLevel}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300">
                        {weatherData.weatherSummary} ({weatherData.temperatureC}°C)
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                        <div className="rounded bg-[#090D16] p-2">
                          <div className="text-[10px] text-slate-400 flex items-center gap-1">
                            <Droplets className="h-3 w-3 text-cyan-400" /> Rainfall
                          </div>
                          <div className="text-white font-bold mt-0.5">
                            {weatherData.precipitationMm} mm
                          </div>
                        </div>
                        <div className="rounded bg-[#090D16] p-2">
                          <div className="text-[10px] text-slate-400 flex items-center gap-1">
                            <Wind className="h-3 w-3 text-blue-400" /> Wind
                          </div>
                          <div className="text-white font-bold mt-0.5">
                            {weatherData.windSpeedKmh} km/h
                          </div>
                        </div>
                      </div>
                      {weatherData.riverDischargeM3s !== null && (
                        <div className="text-[11px] font-mono text-cyan-300">
                          GloFAS River Discharge: {weatherData.riverDischargeM3s} m³/s
                        </div>
                      )}
                      <div className="text-[10px] text-slate-500">
                        Source: {weatherData.source}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                      {weatherData?.error ??
                        "Live weather API unavailable. Only simulated scenario hazard layers are displayed."}
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-800 bg-[#111828] p-3 space-y-1">
                    <div className="text-[10px] font-mono uppercase text-amber-300">
                      Simulated Scenario Hazards ({snapshot.hazards.length})
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Flood polygons shown in red/amber are simulated disaster scenario zones, separate from live meteorological readings.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* MAIN FULL-SIZE SATELLITE MAP */}
        <div className="relative flex-1 min-w-0 h-full bg-[#070B12]">
          <div ref={mapContainerRef} className="w-full h-full z-0" />

          {/* Live Coordinates HUD Pill */}
          <div className="absolute top-3 right-3 z-[400] bg-[#0B111E]/90 backdrop-blur-md border border-slate-700/80 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-200 shadow-lg flex items-center gap-3">
            <span>
              LAT <b className="text-cyan-300">{cursorCoord.lat.toFixed(4)}</b>
            </span>
            <span>
              LNG <b className="text-cyan-300">{cursorCoord.lng.toFixed(4)}</b>
            </span>
            <span className="text-slate-400">Z{currentZoom}</span>
          </div>
        </div>

        {/* OPTIONAL RIGHT INFORMATION PANEL (Opens on marker click) */}
        {selectedInfo && (
          <aside className="w-[310px] shrink-0 bg-[#0D1322] border-l border-slate-800 p-4 flex flex-col gap-3 overflow-y-auto z-20">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                  {selectedInfo.category}
                </span>
                <h3 className="text-sm font-bold text-white mt-0.5">
                  {selectedInfo.title}
                </h3>
                <p className="text-xs text-slate-400">{selectedInfo.subtitle}</p>
              </div>
              <button
                onClick={() => setSelectedInfo(null)}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-[11px] font-mono text-indigo-200">
                {selectedInfo.status}
              </span>
              {selectedInfo.severity && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[11px] font-mono text-rose-300">
                  {selectedInfo.severity}
                </span>
              )}
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#090D16] p-2.5 text-[11px] font-mono text-slate-300 flex items-center gap-2">
              <Navigation className="h-3.5 w-3.5 text-cyan-400" />
              {selectedInfo.lat.toFixed(5)}, {selectedInfo.lng.toFixed(5)}
            </div>

            <div className="space-y-1.5">
              {selectedInfo.details.map((d) => (
                <div
                  key={d.label}
                  className="rounded-lg border border-slate-800/80 bg-[#111828] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-400">{d.label}</span>
                  <span className="font-mono text-slate-100 text-right">
                    {d.value}
                  </span>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
