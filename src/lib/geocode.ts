/**
 * Approximate lat/lng lookup for shipment origin/destination location
 * strings (free text like "Shanghai, CN" entered on the add-shipment
 * form). This powers the shipment map (see supply-chain/shipment-map.tsx).
 *
 * There is no live geocoding API call here — for a location we recognize
 * we return its real published coordinates; for anything we don't
 * recognize we derive a deterministic (but not real) position from the
 * string itself, so the same free-text location always plots at the same
 * point instead of jumping around. The map UI labels this clearly.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

// A modest set of common freight origin / data-center-market destination
// cities, matched case-insensitively against the start of the location
// string (so "Shanghai, CN" and "Shanghai" both match "shanghai").
const KNOWN_CITIES: Record<string, LatLng> = {
  shanghai: { lat: 31.2304, lng: 121.4737 },
  shenzhen: { lat: 22.5431, lng: 114.0579 },
  guangzhou: { lat: 23.1291, lng: 113.2644 },
  beijing: { lat: 39.9042, lng: 116.4074 },
  "hong kong": { lat: 22.3193, lng: 114.1694 },
  taipei: { lat: 25.033, lng: 121.5654 },
  singapore: { lat: 1.3521, lng: 103.8198 },
  busan: { lat: 35.1796, lng: 129.0756 },
  seoul: { lat: 37.5665, lng: 126.978 },
  tokyo: { lat: 35.6762, lng: 139.6503 },
  yokohama: { lat: 35.4437, lng: 139.638 },
  osaka: { lat: 34.6937, lng: 135.5023 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  "ho chi minh": { lat: 10.8231, lng: 106.6297 },
  bangkok: { lat: 13.7563, lng: 100.5018 },
  rotterdam: { lat: 51.9244, lng: 4.4777 },
  hamburg: { lat: 53.5511, lng: 9.9937 },
  antwerp: { lat: 51.2194, lng: 4.4025 },
  frankfurt: { lat: 50.1109, lng: 8.6821 },
  milan: { lat: 45.4642, lng: 9.19 },
  monterrey: { lat: 25.6866, lng: -100.3161 },
  "mexico city": { lat: 19.4326, lng: -99.1332 },
  "los angeles": { lat: 34.0522, lng: -118.2437 },
  "long beach": { lat: 33.7701, lng: -118.1937 },
  seattle: { lat: 47.6062, lng: -122.3321 },
  chicago: { lat: 41.8781, lng: -87.6298 },
  dallas: { lat: 32.7767, lng: -96.797 },
  houston: { lat: 29.7604, lng: -95.3698 },
  atlanta: { lat: 33.749, lng: -84.388 },
  "new york": { lat: 40.7128, lng: -74.006 },
  "new jersey": { lat: 40.0583, lng: -74.4057 },
  "kansas city": { lat: 39.0997, lng: -94.5786 },
  denver: { lat: 39.7392, lng: -104.9903 },
  phoenix: { lat: 33.4484, lng: -112.074 },
  ashburn: { lat: 39.0438, lng: -77.4874 },
  reston: { lat: 38.9586, lng: -77.3570 },
  richmond: { lat: 37.5407, lng: -77.436 },
  columbus: { lat: 39.9612, lng: -82.9988 },
  "san antonio": { lat: 29.4241, lng: -98.4936 },
  "san jose": { lat: 37.3382, lng: -121.8863 },
  portland: { lat: 45.5152, lng: -122.6784 },
  toronto: { lat: 43.6532, lng: -79.3832 },
};

/** Hard backstop so no code path here can ever return an out-of-range latitude. */
function clampLat(lat: number): number {
  return Math.min(90, Math.max(-90, lat));
}

/** Simple string hash (djb2), used only for the deterministic fallback below. */
function hashString(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = (h * 33) ^ s.charCodeAt(i);
  }
  return h >>> 0;
}

/**
 * Resolves a free-text location string to a lat/lng. Known cities return
 * real coordinates; anything else gets a stable pseudo-random point so the
 * map is still usable for demo/unrecognized data without ever silently
 * dropping a shipment. `isApprox` on the return tells the caller whether
 * this was a real match or a fallback placement.
 */
export function geocodeLocation(location: string): LatLng & { isApprox: boolean } {
  const normalized = location.toLowerCase().trim();
  for (const [city, coords] of Object.entries(KNOWN_CITIES)) {
    if (normalized.startsWith(city) || normalized.includes(`, ${city}`) || normalized.includes(city)) {
      return { lat: clampLat(coords.lat), lng: coords.lng, isApprox: false };
    }
  }
  const h = hashString(normalized || "unknown");
  // Spread fallback points across populated latitude bands (-55..70) and
  // full longitude range, avoiding poles, using the hash for both axes.
  // Module 4 fix #13/#14: this divided by 10000 instead of 12500, so the
  // modulus's full 0..12499 range mapped past the intended -55..70 band —
  // as high as ~101, an impossible latitude (valid range is -90..90). E.g.
  // "Meridian Data Center — Phase 2" hashed to 96.975, which the UI showed
  // as "97.0". Dividing by the same 12500 used in the modulus keeps the
  // result inside the documented band, and the clamp below is a hard
  // backstop against any future fallback formula overshooting again.
  const lat = clampLat(((h % 12500) / 12500) * 125 - 55);
  const lng = (((h >>> 8) % 36000) / 100) - 180;
  return { lat, lng, isApprox: true };
}
