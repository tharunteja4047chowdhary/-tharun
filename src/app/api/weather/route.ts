import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedOperator } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export interface LiveWeatherResponse {
  available: boolean;
  source: string;
  isLive: boolean;
  fetchedAt: string;
  lat: number;
  lng: number;
  temperatureC?: number;
  windSpeedKmh?: number;
  precipitationMm?: number;
  rainMm?: number;
  weatherSummary?: string;
  riverDischargeM3s?: number | null;
  floodWarningLevel?: "NORMAL" | "ELEVATED" | "HIGH";
  error?: string;
}

function describeWeatherCode(code: number): string {
  if (code === 0) return "Clear Sky";
  if (code <= 3) return "Partly Cloudy";
  if (code <= 48) return "Fog / Mist";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow / Ice";
  if (code <= 82) return "Heavy Rain Showers";
  if (code >= 95) return "Thunderstorm";
  return "Overcast";
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthorizedOperator();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const lat = Number(searchParams.get("lat") ?? 13.0827);
  const lng = Number(searchParams.get("lng") ?? 80.2707);

  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  // Optional OpenWeatherMap if user configures OPENWEATHER_API_KEY in .env
  const owmKey = process.env.OPENWEATHER_API_KEY?.trim();
  if (owmKey) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3500);
      const owmRes = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lng}&units=metric&appid=${owmKey}`,
        { signal: controller.signal }
      );
      clearTimeout(t);
      if (owmRes.ok) {
        const d = await owmRes.json();
        const rain1h = Number(d.rain?.["1h"] ?? 0);
        const payload: LiveWeatherResponse = {
          available: true,
          source: "OpenWeatherMap Live API",
          isLive: true,
          fetchedAt: new Date().toISOString(),
          lat,
          lng,
          temperatureC: Number(d.main?.temp ?? 0),
          windSpeedKmh: Number(((d.wind?.speed ?? 0) * 3.6).toFixed(1)),
          precipitationMm: rain1h,
          rainMm: rain1h,
          weatherSummary: d.weather?.[0]?.description ?? "Live Observation",
          riverDischargeM3s: null,
          floodWarningLevel: rain1h >= 25 ? "HIGH" : rain1h >= 8 ? "ELEVATED" : "NORMAL",
        };
        return NextResponse.json(payload);
      }
    } catch {
      // Fall through to keyless Open-Meteo
    }
  }

  // Keyless Live Open-Meteo Weather + River Flood API
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const [weatherRes, floodRes] = await Promise.allSettled([
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,rain,weather_code,wind_speed_10m`,
        { signal: controller.signal }
      ),
      fetch(
        `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lng}&daily=river_discharge&forecast_days=1`,
        { signal: controller.signal }
      ),
    ]);
    clearTimeout(timeout);

    if (weatherRes.status === "fulfilled" && weatherRes.value.ok) {
      const wData = await weatherRes.value.json();
      const cur = wData.current ?? {};
      const precip = Number(cur.precipitation ?? 0);
      const rain = Number(cur.rain ?? 0);

      let riverDischarge: number | null = null;
      if (floodRes.status === "fulfilled" && floodRes.value.ok) {
        const fData = await floodRes.value.json();
        const val = fData.daily?.river_discharge?.[0];
        if (typeof val === "number" && !Number.isNaN(val)) {
          riverDischarge = Number(val.toFixed(1));
        }
      }

      const floodWarningLevel =
        precip >= 20 || (riverDischarge !== null && riverDischarge > 800)
          ? "HIGH"
          : precip >= 5 || (riverDischarge !== null && riverDischarge > 250)
          ? "ELEVATED"
          : "NORMAL";

      const payload: LiveWeatherResponse = {
        available: true,
        source: "Open-Meteo Live Meteorological & GloFAS API",
        isLive: true,
        fetchedAt: new Date().toISOString(),
        lat,
        lng,
        temperatureC: Number(cur.temperature_2m ?? 0),
        windSpeedKmh: Number(cur.wind_speed_10m ?? 0),
        precipitationMm: precip,
        rainMm: rain,
        weatherSummary: describeWeatherCode(Number(cur.weather_code ?? 0)),
        riverDischargeM3s: riverDischarge,
        floodWarningLevel,
      };
      return NextResponse.json(payload);
    }
  } catch {
    // Offline or network blocked
  }

  const offlinePayload: LiveWeatherResponse = {
    available: false,
    source: "External Weather Feed Unreachable",
    isLive: false,
    fetchedAt: new Date().toISOString(),
    lat,
    lng,
    error: "Live weather API unavailable (offline or timed out). Only simulated hazard layers are shown.",
  };
  return NextResponse.json(offlinePayload);
}
