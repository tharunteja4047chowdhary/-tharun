import { LatLng } from "./types";

const EARTH_RADIUS_KM = 6371;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Haversine distance in kilometers between two coordinates. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total polyline length in km. */
export function routeDistanceKm(points: LatLng[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += haversineKm(points[i], points[i + 1]);
  }
  return total;
}

/** Point-in-polygon using ray casting. */
export function pointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function orientation(p: LatLng, q: LatLng, r: LatLng): number {
  const val =
    (q.lng - p.lng) * (r.lat - q.lat) - (q.lat - p.lat) * (r.lng - q.lng);
  if (Math.abs(val) < 1e-12) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(p: LatLng, q: LatLng, r: LatLng): boolean {
  return (
    q.lng <= Math.max(p.lng, r.lng) + 1e-12 &&
    q.lng >= Math.min(p.lng, r.lng) - 1e-12 &&
    q.lat <= Math.max(p.lat, r.lat) + 1e-12 &&
    q.lat >= Math.min(p.lat, r.lat) - 1e-12
  );
}

/** Checks if segment AB intersects segment CD. */
export function segmentsIntersect(
  a: LatLng,
  b: LatLng,
  c: LatLng,
  d: LatLng
): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a, c, b)) return true;
  if (o2 === 0 && onSegment(a, d, b)) return true;
  if (o3 === 0 && onSegment(c, a, d)) return true;
  if (o4 === 0 && onSegment(c, b, d)) return true;
  return false;
}

/** Checks whether segment AB enters or crosses a polygon (including midpoint sampling). */
export function segmentIntersectsPolygon(
  a: LatLng,
  b: LatLng,
  polygon: LatLng[]
): boolean {
  if (polygon.length < 3) return false;
  if (pointInPolygon(a, polygon) || pointInPolygon(b, polygon)) return true;
  const mid = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
  if (pointInPolygon(mid, polygon)) return true;

  for (let i = 0; i < polygon.length; i++) {
    const c = polygon[i];
    const d = polygon[(i + 1) % polygon.length];
    if (segmentsIntersect(a, b, c, d)) return true;
  }
  return false;
}

/** Checks if any segment of a route (from current waypoint onward) intersects a polygon. */
export function routeIntersectsPolygon(
  route: LatLng[],
  polygon: LatLng[],
  startIndex = 0
): boolean {
  if (route.length < 2) return false;
  const start = Math.max(0, Math.min(startIndex, route.length - 2));
  for (let i = start; i < route.length - 1; i++) {
    if (segmentIntersectsPolygon(route[i], route[i + 1], polygon)) {
      return true;
    }
  }
  return false;
}

/** Generates a realistic jagged/octagonal GeoJSON-like polygon around a center coordinate. */
export function createHazardPolygon(
  centerLat: number,
  centerLng: number,
  radiusMeters: number,
  sides = 8
): LatLng[] {
  const dLat = radiusMeters / 111320;
  const dLng = radiusMeters / (111320 * Math.cos(toRad(centerLat)));
  const points: LatLng[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (2 * Math.PI * i) / sides;
    const jitter = i % 2 === 0 ? 1.08 : 0.88;
    points.push({
      lat: Number((centerLat + Math.sin(angle) * dLat * jitter).toFixed(6)),
      lng: Number((centerLng + Math.cos(angle) * dLng * jitter).toFixed(6)),
    });
  }
  return points;
}

/** Offsets a center coordinate by (eastKm, northKm) accurately for any latitude. */
export function offsetLatLng(
  centerLat: number,
  centerLng: number,
  eastKm: number,
  northKm: number
): LatLng {
  const dLat = northKm / 111.32;
  const dLng = eastKm / (111.32 * Math.max(0.2, Math.cos(toRad(centerLat))));
  return {
    lat: Number((centerLat + dLat).toFixed(6)),
    lng: Number((centerLng + dLng).toFixed(6)),
  };
}

/** Linearly interpolates a coordinate along segment A -> B. */
export function lerpLatLng(a: LatLng, b: LatLng, t: number): LatLng {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    lat: a.lat + (b.lat - a.lat) * clamped,
    lng: a.lng + (b.lng - a.lng) * clamped,
  };
}
