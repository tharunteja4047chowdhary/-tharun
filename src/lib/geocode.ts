export interface ResolvedLocation {
  lat: number;
  lng: number;
  name: string;
}

const BUILTIN_CITIES: Array<{
  keys: string[];
  lat: number;
  lng: number;
  name: string;
}> = [
  { keys: ["san francisco", "sf", "bay area"], lat: 37.766, lng: -122.435, name: "San Francisco Bayfront" },
  { keys: ["chennai", "madras"], lat: 13.0827, lng: 80.2707, name: "Chennai Metro" },
  { keys: ["bengaluru", "bangalore"], lat: 12.9716, lng: 77.5946, name: "Bengaluru Urban" },
  { keys: ["mumbai", "bombay"], lat: 19.076, lng: 72.8777, name: "Mumbai Coastal" },
  { keys: ["delhi", "new delhi"], lat: 28.6139, lng: 77.209, name: "New Delhi NCR" },
  { keys: ["hyderabad"], lat: 17.385, lng: 78.4867, name: "Hyderabad Metro" },
  { keys: ["kolkata", "calcutta"], lat: 22.5726, lng: 88.3639, name: "Kolkata Delta" },
  { keys: ["pune"], lat: 18.5204, lng: 73.8567, name: "Pune Metro" },
  { keys: ["kochi", "cochin"], lat: 9.9312, lng: 76.2673, name: "Kochi Harbor" },
  { keys: ["coimbatore"], lat: 11.0168, lng: 76.9558, name: "Coimbatore Sector" },
  { keys: ["new york", "nyc", "manhattan"], lat: 40.7128, lng: -74.006, name: "New York Harbor" },
  { keys: ["miami"], lat: 25.7617, lng: -80.1918, name: "Miami Coastal" },
  { keys: ["houston"], lat: 29.7604, lng: -95.3698, name: "Houston Gulf Corridor" },
  { keys: ["austin"], lat: 30.2672, lng: -97.7431, name: "Austin Central" },
  { keys: ["seattle"], lat: 47.6062, lng: -122.3321, name: "Seattle Puget Sound" },
  { keys: ["london"], lat: 51.5072, lng: -0.1276, name: "London Thames" },
  { keys: ["tokyo"], lat: 35.6762, lng: 139.6503, name: "Tokyo Bay" },
  { keys: ["singapore"], lat: 1.3521, lng: 103.8198, name: "Singapore Strait" },
];

export async function resolveLocationQuery(
  query: string
): Promise<ResolvedLocation | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  // Direct "lat, lng" input
  const coordMatch = trimmed.match(
    /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/
  );
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (lat >= -85 && lat <= 85 && lng >= -180 && lng <= 180) {
      return {
        lat,
        lng,
        name: `Sector (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
      };
    }
  }

  // Try OpenStreetMap Nominatim live geocoding first
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
        trimmed
      )}`,
      {
        headers: {
          "User-Agent": "AEGIS-FLOW-Emergency-Platform/1.0",
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const items = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      if (items.length > 0) {
        const shortName = items[0].display_name.split(",").slice(0, 2).join(",").trim();
        return {
          lat: Number(items[0].lat),
          lng: Number(items[0].lon),
          name: shortName || trimmed,
        };
      }
    }
  } catch {
    // Fall back to built-in regional gazetteer
  }

  const lower = trimmed.toLowerCase();
  const match = BUILTIN_CITIES.find((c) =>
    c.keys.some((k) => lower.includes(k))
  );
  if (match) {
    return { lat: match.lat, lng: match.lng, name: match.name };
  }

  return null;
}

export async function reverseGeocodeLabel(
  lat: number,
  lng: number
): Promise<string> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&zoom=12&lat=${lat}&lon=${lng}`,
      {
        headers: {
          "User-Agent": "AEGIS-FLOW-Emergency-Platform/1.0",
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const data = (await res.json()) as {
        address?: {
          city?: string;
          town?: string;
          suburb?: string;
          state_district?: string;
          state?: string;
        };
        name?: string;
      };
      const addr = data.address;
      const city =
        addr?.city ||
        addr?.town ||
        addr?.suburb ||
        addr?.state_district ||
        data.name;
      if (city) {
        return addr?.state ? `${city}, ${addr.state}` : city;
      }
    }
  } catch {
    // Fallback to coordinates
  }
  return `Live GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
}
