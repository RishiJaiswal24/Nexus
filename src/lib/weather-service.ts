/**
 * Live weather-forecast lookups for the schedule-risk engine, backed by
 * Open-Meteo (https://open-meteo.com) — free, no API key required.
 *
 * Open-Meteo's forecast endpoint only covers roughly the next 16 days, so
 * this is deliberately scoped to "does the near-term forecast raise risk
 * for this outdoor activity", not a substitute for the seasonal heuristic
 * that still covers dates further out. schedule-engine.ts's
 * seasonalWeatherHeuristic() prefers a live day if one is available and
 * falls back to the heuristic otherwise.
 */

export interface DailyWeather {
  dateIso: string;
  precipitationProbabilityMax: number; // 0-100
  windSpeedMaxKmh: number;
  tempMaxC: number;
  tempMinC: number;
}

export type WeatherOutlook = Map<string, DailyWeather>;

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";

/**
 * Fetches the daily forecast for a site and returns it keyed by ISO date
 * (yyyy-mm-dd). Returns an empty map on any failure — callers should treat
 * that as "no live forecast available" and fall back to the heuristic
 * rather than surfacing an error, since this is a supplementary signal.
 */
export async function fetchWeatherOutlook(lat: number, lon: number): Promise<WeatherOutlook> {
  const outlook: WeatherOutlook = new Map();
  try {
    const url = new URL(OPEN_METEO_URL);
    url.searchParams.set("latitude", String(lat));
    url.searchParams.set("longitude", String(lon));
    url.searchParams.set(
      "daily",
      "precipitation_probability_max,windspeed_10m_max,temperature_2m_max,temperature_2m_min"
    );
    url.searchParams.set("forecast_days", "16");
    url.searchParams.set("timezone", "auto");

    const res = await fetch(url.toString(), { cache: "no-store" });
    if (!res.ok) return outlook;
    const data = await res.json();

    const dates: string[] = data?.daily?.time ?? [];
    const precip: number[] = data?.daily?.precipitation_probability_max ?? [];
    const wind: number[] = data?.daily?.windspeed_10m_max ?? [];
    const tMax: number[] = data?.daily?.temperature_2m_max ?? [];
    const tMin: number[] = data?.daily?.temperature_2m_min ?? [];

    dates.forEach((dateIso, i) => {
      outlook.set(dateIso, {
        dateIso,
        precipitationProbabilityMax: precip[i] ?? 0,
        windSpeedMaxKmh: wind[i] ?? 0,
        tempMaxC: tMax[i] ?? 0,
        tempMinC: tMin[i] ?? 0,
      });
    });
  } catch {
    // Network/parse failure — return whatever (empty) map we have. The
    // caller falls back to the seasonal heuristic.
  }
  return outlook;
}
