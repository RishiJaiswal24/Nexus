import { KbDocument } from "@/lib/ingestion-data";
import {
  ScheduleActivity,
  RiskLevel,
  ScheduleSettings,
  WorkforceResource,
  defaultTradeCapacity,
} from "@/lib/schedule-data";
import { FloatHistoryPoint } from "@/lib/server/schedule-store";
import { DailyWeather, WeatherOutlook } from "@/lib/weather-service";

// ---------------------------------------------------------------------------
// Date helpers — calendar-aware. When the project calendar excludes some
// weekdays (a 5-day or 6-day calendar), offsets are counted in *working*
// days and converted to a real date by walking the calendar and skipping
// non-working days, instead of always assuming every day is a work day.
// ---------------------------------------------------------------------------

function addCalendarDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + Math.round(days));
  return d.toISOString().slice(0, 10);
}

function dayOfWeek(iso: string): number {
  return new Date(iso + "T00:00:00Z").getUTCDay();
}

function isFullCalendar(workingDays: number[]): boolean {
  return workingDays.length >= 7;
}

/** Converts a working-day offset from the project anchor into a real calendar date. */
function addScheduleOffset(anchorIso: string, offsetDays: number, workingDays: number[]): string {
  if (isFullCalendar(workingDays) || offsetDays === 0) return addCalendarDays(anchorIso, offsetDays);
  const direction = offsetDays >= 0 ? 1 : -1;
  const remaining = Math.round(Math.abs(offsetDays));
  let date = anchorIso;
  let counted = 0;
  while (counted < remaining) {
    date = addCalendarDays(date, direction);
    if (workingDays.includes(dayOfWeek(date))) counted++;
  }
  return date;
}

/** Number of working days between two ISO dates (a -> b), signed. Used for progress variance. */
function workingDaysBetween(fromIso: string, toIso: string, workingDays: number[]): number {
  if (fromIso === toIso) return 0;
  const direction = toIso > fromIso ? 1 : -1;
  let date = fromIso;
  let count = 0;
  while (date !== toIso) {
    date = addCalendarDays(date, direction);
    if (isFullCalendar(workingDays) || workingDays.includes(dayOfWeek(date))) count++;
  }
  return count * direction;
}

function formatDate(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function monthOf(iso: string): number {
  return new Date(iso + "T00:00:00Z").getUTCMonth(); // 0-11
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Circular-dependency guard. A schedule with a predecessor cycle has no
// well-defined critical path, so CPM calculation is blocked rather than
// silently rendering a partial/incorrect result.
// ---------------------------------------------------------------------------

export class ScheduleCycleError extends Error {
  cycleActivityIds: string[];
  constructor(cycleActivityIds: string[]) {
    super(
      `Schedule contains a circular dependency involving: ${cycleActivityIds.join(", ")}. ` +
        "Remove or re-sequence one of these predecessor links before the critical path can be calculated."
    );
    this.name = "ScheduleCycleError";
    this.cycleActivityIds = cycleActivityIds;
  }
}

/** Returns the activity IDs that sit on at least one dependency cycle, or an empty array if the graph is a valid DAG. */
export function findCycleActivityIds(activities: ScheduleActivity[]): string[] {
  const byId = new Map(activities.map((a) => [a.id, a]));
  const inDegree = new Map(activities.map((a) => [a.id, 0]));
  const successors = new Map<string, string[]>();
  for (const a of activities) {
    for (const p of a.predecessors) {
      if (!byId.has(p)) continue; // dangling predecessor reference — not a cycle, handled elsewhere
      successors.set(p, [...(successors.get(p) ?? []), a.id]);
      inDegree.set(a.id, (inDegree.get(a.id) ?? 0) + 1);
    }
  }
  const queue = activities.filter((a) => (inDegree.get(a.id) ?? 0) === 0).map((a) => a.id);
  const visited = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    visited.add(id);
    for (const succId of successors.get(id) ?? []) {
      inDegree.set(succId, (inDegree.get(succId) ?? 0) - 1);
      if (inDegree.get(succId) === 0) queue.push(succId);
    }
  }
  return activities.filter((a) => !visited.has(a.id)).map((a) => a.id);
}

// ---------------------------------------------------------------------------
// Critical path method — forward pass, backward pass, float.
// `overrides` lets the what-if simulator add extra days to one activity's
// duration without mutating the base seed data.
// ---------------------------------------------------------------------------

export interface CpmActivity extends ScheduleActivity {
  earlyStart: number;
  earlyFinish: number;
  lateStart: number;
  lateFinish: number;
  totalFloat: number;
  isCritical: boolean;
  startDateIso: string;
  finishDateIso: string;
  startDate: string;
  finishDate: string;
}

export interface CpmResult {
  activities: CpmActivity[];
  projectDurationDays: number;
  projectFinishIso: string;
  projectFinish: string;
}

export function calculateCpm(
  activities: ScheduleActivity[],
  settings: ScheduleSettings,
  durationOverrides: Record<string, number> = {}
): CpmResult {
  // Block the calculation outright when the predecessor graph has a cycle —
  // early/late dates and float are meaningless until it's fixed.
  const cycleIds = findCycleActivityIds(activities);
  if (cycleIds.length > 0) {
    throw new ScheduleCycleError(cycleIds);
  }

  const byId = new Map(activities.map((a) => [a.id, a]));
  const duration = (a: ScheduleActivity) => a.durationDays + (durationOverrides[a.id] ?? 0);

  // Topological order (Kahn's algorithm) — safe now that we know there's no cycle.
  const inDegree = new Map(activities.map((a) => [a.id, a.predecessors.filter((p) => byId.has(p)).length]));
  const queue = activities.filter((a) => (inDegree.get(a.id) ?? 0) === 0).map((a) => a.id);
  const order: string[] = [];
  const successors = new Map<string, string[]>();
  for (const a of activities) {
    for (const p of a.predecessors) {
      if (!byId.has(p)) continue; // dangling predecessor id — ignore rather than crash
      successors.set(p, [...(successors.get(p) ?? []), a.id]);
    }
  }
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const succId of successors.get(id) ?? []) {
      inDegree.set(succId, (inDegree.get(succId) ?? 0) - 1);
      if (inDegree.get(succId) === 0) queue.push(succId);
    }
  }

  const earlyStart = new Map<string, number>();
  const earlyFinish = new Map<string, number>();
  for (const id of order) {
    const a = byId.get(id)!;
    const validPreds = a.predecessors.filter((p) => byId.has(p));
    const es = validPreds.length === 0 ? 0 : Math.max(...validPreds.map((p) => earlyFinish.get(p) ?? 0));
    earlyStart.set(id, es);
    earlyFinish.set(id, es + duration(a));
  }

  const projectDurationDays = Math.max(0, ...Array.from(earlyFinish.values()));

  const lateFinish = new Map<string, number>();
  const lateStart = new Map<string, number>();
  for (const id of [...order].reverse()) {
    const a = byId.get(id)!;
    const succIds = successors.get(id) ?? [];
    const lf = succIds.length === 0 ? projectDurationDays : Math.min(...succIds.map((s) => lateStart.get(s) ?? projectDurationDays));
    lateFinish.set(id, lf);
    lateStart.set(id, lf - duration(a));
  }

  const cpmActivities: CpmActivity[] = activities.map((a) => {
    const es = earlyStart.get(a.id) ?? 0;
    const ef = earlyFinish.get(a.id) ?? 0;
    const ls = lateStart.get(a.id) ?? 0;
    const lf = lateFinish.get(a.id) ?? 0;
    const totalFloat = Math.round((ls - es) * 10) / 10;
    const startDateIso = addScheduleOffset(settings.projectStartIso, es, settings.workingDays);
    const finishDateIso = addScheduleOffset(settings.projectStartIso, ef, settings.workingDays);
    return {
      ...a,
      earlyStart: es,
      earlyFinish: ef,
      lateStart: ls,
      lateFinish: lf,
      totalFloat,
      isCritical: totalFloat <= 0,
      startDateIso,
      finishDateIso,
      startDate: formatDate(startDateIso),
      finishDate: formatDate(finishDateIso),
    };
  });

  const projectFinishIso = addScheduleOffset(settings.projectStartIso, projectDurationDays, settings.workingDays);
  return {
    activities: cpmActivities,
    projectDurationDays,
    projectFinishIso,
    projectFinish: formatDate(projectFinishIso),
  };
}

// ---------------------------------------------------------------------------
// Procurement / lead-time cross-check against the Module 1 knowledge base.
// Looks for "lead time N weeks" style language in the linked document and
// compares it against the activity's own planned duration.
// ---------------------------------------------------------------------------

const LEAD_TIME_PATTERN = /lead time\s*(\d+)\s*weeks?/i;

export function findLeadTimeWeeks(doc: KbDocument | undefined): number | null {
  if (!doc) return null;
  const haystacks = [
    doc.extractedText ?? "",
    ...doc.chunks.map((c) => c.text || c.preview),
    Object.values(doc.metadata).join(" "),
  ];
  for (const text of haystacks) {
    const m = text.match(LEAD_TIME_PATTERN);
    if (m) return parseInt(m[1], 10);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Weather risk — two layers, clearly labeled wherever they surface:
//
// 1. Live forecast (preferred): if the caller supplied a WeatherOutlook
//    (fetched from Open-Meteo, see weather-service.ts) and the activity's
//    start date falls inside that forecast window (~16 days), score is
//    derived from the actual predicted precipitation probability / wind
//    speed for that day and the site. Factor copy is prefixed
//    "Live forecast (Open-Meteo)".
// 2. Seasonal heuristic (fallback): a fixed calendar-month lookup used for
//    any outdoor activity whose date is outside the live forecast window,
//    or when no site location / forecast is configured. Factor copy is
//    prefixed "Seasonal weather heuristic" and explicitly says it is not a
//    live forecast, so it's never confused with layer 1.
// ---------------------------------------------------------------------------

const ELEVATED_WEATHER_MONTHS = new Set([5, 6, 7, 8]); // Jun-Sep: severe thunderstorm season
const WINTER_WEATHER_MONTHS = new Set([11, 0, 1]); // Dec-Feb: winter weather

const LIVE_PRECIP_THRESHOLD = 50; // % probability of precipitation that day
const LIVE_WIND_THRESHOLD_KMH = 40; // sustained/gust max wind speed

function liveForecastRisk(day: DailyWeather): { score: number; factor: string | null } {
  const highPrecip = day.precipitationProbabilityMax >= LIVE_PRECIP_THRESHOLD;
  const highWind = day.windSpeedMaxKmh >= LIVE_WIND_THRESHOLD_KMH;
  const freezing = day.tempMinC <= 0;

  if (!highPrecip && !highWind && !freezing) {
    return { score: 0, factor: null };
  }

  const conditions: string[] = [];
  let score = 0;
  if (highPrecip) {
    conditions.push(`${Math.round(day.precipitationProbabilityMax)}% chance of precipitation`);
    score += 14;
  }
  if (highWind) {
    conditions.push(`${Math.round(day.windSpeedMaxKmh)} km/h max wind`);
    score += 12;
  }
  if (freezing) {
    conditions.push(`low of ${Math.round(day.tempMinC)}\u00b0C`);
    score += 8;
  }

  return {
    score: Math.min(30, score),
    factor: `Live forecast (Open-Meteo) for ${day.dateIso}: outdoor work scheduled with ${conditions.join(
      ", "
    )}.`,
  };
}

function seasonalWeatherHeuristic(
  startIso: string,
  outdoor: boolean,
  outlook?: WeatherOutlook
): { score: number; factor: string | null } {
  if (!outdoor) return { score: 0, factor: null };

  const liveDay = outlook?.get(startIso);
  if (liveDay) {
    return liveForecastRisk(liveDay);
  }

  const m = monthOf(startIso);
  if (ELEVATED_WEATHER_MONTHS.has(m)) {
    return {
      score: 12,
      factor:
        "Seasonal weather heuristic: outdoor work scheduled during elevated thunderstorm-season risk (Jun\u2013Sep). Not a live forecast \u2014 outside the ~16-day forecast window or no project site location configured.",
    };
  }
  if (WINTER_WEATHER_MONTHS.has(m)) {
    return {
      score: 10,
      factor:
        "Seasonal weather heuristic: outdoor work scheduled during winter-weather risk window (Dec\u2013Feb). Not a live forecast \u2014 outside the ~16-day forecast window or no project site location configured.",
    };
  }
  return { score: 0, factor: null };
}

// ---------------------------------------------------------------------------
// Workforce contention — for each trade, walk each activity's day span and
// flag any activity that overlaps more concurrent same-trade activities than
// the trade's real available capacity (available crews minus crews already
// allocated elsewhere), sourced from the workforce resource table.
// ---------------------------------------------------------------------------

function capacityFor(trade: string, resources: WorkforceResource[]): number {
  const matches = resources.filter((r) => r.trade === trade);
  if (matches.length === 0) return defaultTradeCapacity;
  const total = matches.reduce((sum, r) => sum + Math.max(0, r.availableCrews - r.currentAllocation), 0);
  return Math.max(0, total);
}

function workforceContention(activities: CpmActivity[], resources: WorkforceResource[]): Map<string, string> {
  const flags = new Map<string, string>();
  const byTrade = new Map<string, CpmActivity[]>();
  for (const a of activities) {
    if (a.percentComplete >= 100) continue; // completed work no longer competes for crew
    byTrade.set(a.trade, [...(byTrade.get(a.trade) ?? []), a]);
  }
  for (const [trade, group] of byTrade) {
    const capacity = capacityFor(trade, resources);
    for (const a of group) {
      const overlapping = group.filter(
        (b) => b.id !== a.id && b.earlyStart < a.earlyFinish && a.earlyStart < b.earlyFinish
      );
      if (overlapping.length + 1 > capacity) {
        flags.set(
          a.id,
          `Workforce contention: ${overlapping.length + 1} concurrent ${trade} activities exceed the ${capacity}-crew available capacity.`
        );
      }
    }
  }
  return flags;
}

// ---------------------------------------------------------------------------
// Predictive layer — combines several real signals (historical activity
// delay, vendor/procurement delay history, float erosion rate, progress
// variance, weather) into a single delay-probability estimate via a small
// logistic model. This is a transparent, hand-weighted heuristic model, not
// a trained ML model — but unlike the old scheme it responds to actual
// historical and time-series data rather than only static thresholds.
// ---------------------------------------------------------------------------

function logistic(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/** Average (planned-finish -> actual-finish) lateness in days for completed activities matching a predicate. Null if no data yet. */
function historicalLateness(
  completed: CpmActivity[],
  predicate: (a: CpmActivity) => boolean
): number | null {
  const matches = completed.filter(predicate).filter((a) => a.actualFinishIso);
  if (matches.length === 0) return null;
  const deltas = matches.map((a) => {
    const planned = new Date(a.finishDateIso + "T00:00:00Z").getTime();
    const actual = new Date(a.actualFinishIso + "T00:00:00Z").getTime();
    return (actual - planned) / (1000 * 60 * 60 * 24);
  });
  return deltas.reduce((s, d) => s + d, 0) / deltas.length;
}

function floatErosionPerDay(history: FloatHistoryPoint[]): number | null {
  if (history.length < 2) return null;
  const first = history[0];
  const last = history[history.length - 1];
  const days = (last.capturedAtMs - first.capturedAtMs) / (1000 * 60 * 60 * 24);
  if (days < 0.5) return null;
  // Positive = float shrinking over time (bad); negative = float growing (good).
  return (first.totalFloat - last.totalFloat) / days;
}

export interface DelayProbabilityResult {
  probability: number; // 0-100
  contributions: string[];
}

function computeDelayProbability(
  a: CpmActivity,
  weatherScore: number,
  leadTimeOverageDays: number | null,
  historicalDelayDays: number | null,
  vendorDelayDays: number | null,
  erosionPerDay: number | null,
  progressVarianceDays: number | null,
  workingDays: number[]
): DelayProbabilityResult {
  const contributions: string[] = [];
  let z = -2.2; // baseline: most activities do not slip

  if (a.isCritical) {
    z += 1.8;
    contributions.push("On the critical path.");
  } else if (a.totalFloat <= 5) {
    z += 0.9;
    contributions.push(`Only ${a.totalFloat}d of float remaining.`);
  }

  if (historicalDelayDays !== null && historicalDelayDays > 0) {
    z += Math.min(1.5, historicalDelayDays * 0.12);
    contributions.push(
      `${a.trade} activities of this type have historically finished ${historicalDelayDays.toFixed(1)}d late on average.`
    );
  }

  if (vendorDelayDays !== null && vendorDelayDays > 0) {
    z += Math.min(1.2, vendorDelayDays * 0.1);
    contributions.push(`Procurement for this trade has averaged ${vendorDelayDays.toFixed(1)}d late historically.`);
  }

  if (leadTimeOverageDays !== null && leadTimeOverageDays > 0) {
    z += Math.min(1.2, leadTimeOverageDays * 0.05);
    contributions.push(`Vendor-stated lead time exceeds the scheduled window by ${leadTimeOverageDays}d.`);
  }

  if (erosionPerDay !== null && erosionPerDay > 0) {
    z += Math.min(1.3, erosionPerDay * 0.6);
    contributions.push(`Float has been eroding at ~${erosionPerDay.toFixed(2)}d per day.`);
  }

  if (progressVarianceDays !== null && progressVarianceDays > 0) {
    z += Math.min(1.2, progressVarianceDays * 0.08);
    contributions.push(`Progress is behind the planned pace by an estimated ${Math.round(progressVarianceDays)} working day(s).`);
  }

  if (weatherScore > 0) {
    z += weatherScore * 0.03;
  }

  void workingDays; // reserved: available for future calendar-weighted refinements
  const probability = Math.round(logistic(z) * 100);
  return { probability, contributions };
}

// ---------------------------------------------------------------------------
// Composite risk scoring
// ---------------------------------------------------------------------------

export interface RiskAssessment {
  activity: CpmActivity;
  riskScore: number;
  riskLevel: RiskLevel;
  riskFactors: string[];
  leadTimeWeeks: number | null;
  leadTimeOverageDays: number | null;
  delayProbability: number;
}

function riskLevelFor(score: number): RiskLevel {
  if (score >= 65) return "Critical";
  if (score >= 40) return "High";
  if (score >= 18) return "Medium";
  return "Low";
}

function assessOne(
  a: CpmActivity,
  docsById: Map<string, KbDocument>,
  contention: Map<string, string>,
  completed: CpmActivity[],
  floatHistoryByActivity: Map<string, FloatHistoryPoint[]>,
  workingDays: number[],
  today: string,
  weatherOutlook?: WeatherOutlook
): RiskAssessment {
  const factors: string[] = [];
  let score = 0;

  if (a.percentComplete >= 100) {
    return {
      activity: a,
      riskScore: 0,
      riskLevel: "Low" as RiskLevel,
      riskFactors: ["Activity complete."],
      leadTimeWeeks: null,
      leadTimeOverageDays: null,
      delayProbability: 0,
    };
  }

  if (a.isCritical) {
    score += 40;
    factors.push("On the critical path \u2014 zero float, any slip pushes project finish.");
  } else if (a.totalFloat <= 5) {
    score += 20;
    factors.push(`Only ${a.totalFloat} day${a.totalFloat === 1 ? "" : "s"} of float \u2014 near-critical.`);
  }

  let leadTimeWeeks: number | null = null;
  let leadTimeOverageDays: number | null = null;
  if (a.category === "Procurement" && a.linkedDocId) {
    leadTimeWeeks = findLeadTimeWeeks(docsById.get(a.linkedDocId));
    if (leadTimeWeeks !== null) {
      const leadTimeDays = leadTimeWeeks * 7;
      if (leadTimeDays > a.durationDays) {
        leadTimeOverageDays = leadTimeDays - a.durationDays;
        const weeksOver = Math.ceil(leadTimeOverageDays / 7);
        score += Math.min(30, 10 + weeksOver * 3);
        factors.push(
          `Vendor-stated lead time (${leadTimeWeeks} weeks) exceeds the ${Math.round(a.durationDays / 7)}-week window scheduled for this activity by ${weeksOver} week${weeksOver === 1 ? "" : "s"}.`
        );
      }
    }
  }

  const weather = seasonalWeatherHeuristic(a.startDateIso, a.outdoor, weatherOutlook);
  if (weather.factor) {
    score += weather.score;
    factors.push(weather.factor);
  }

  const contentionNote = contention.get(a.id);
  if (contentionNote) {
    score += 15;
    factors.push(contentionNote);
  }

  // --- Predictive layer inputs ---
  const historicalDelayDays = historicalLateness(completed, (c) => c.trade === a.trade);
  const vendorDelayDays =
    a.category === "Procurement"
      ? historicalLateness(completed, (c) => c.category === "Procurement" && c.trade === a.trade)
      : null;
  const erosionPerDay = floatErosionPerDay(floatHistoryByActivity.get(a.id) ?? []);
  let progressVarianceDays: number | null = null;
  if (today >= a.startDateIso) {
    const elapsedWorking = workingDaysBetween(a.startDateIso, today, workingDays);
    const expectedPct = Math.min(100, Math.max(0, (elapsedWorking / Math.max(1, a.durationDays)) * 100));
    const variancePct = expectedPct - a.percentComplete;
    if (variancePct > 0) {
      progressVarianceDays = (variancePct / 100) * a.durationDays;
      factors.push(
        `Behind planned progress: ${a.percentComplete}% complete vs. an expected ~${Math.round(expectedPct)}% by today.`
      );
    }
  }

  const { probability: delayProbability } = computeDelayProbability(
    a,
    weather.score,
    leadTimeOverageDays,
    historicalDelayDays,
    vendorDelayDays,
    erosionPerDay,
    progressVarianceDays,
    workingDays
  );

  if (factors.length === 0) factors.push("No elevated risk factors detected.");

  score = Math.min(100, score);
  return {
    activity: a,
    riskScore: score,
    riskLevel: riskLevelFor(score),
    riskFactors: factors,
    leadTimeWeeks,
    leadTimeOverageDays,
    delayProbability,
  };
}

// A predecessor being High/Critical risk should visibly raise a direct
// successor's own assessment — otherwise two activities linked
// "Procurement \u2192 Installation" can show wildly inconsistent risk (e.g.
// 40% vs 10%) purely because float happens to cushion the successor from
// the *structural* CPM propagation. This is a bounded, one-hop cascade
// (direct predecessors only) layered on top of each activity's own score,
// not a replacement for it.
const CASCADE_RISK_LEVELS = new Set<RiskLevel>(["High", "Critical"]);

function cascadePredecessorRisk(
  base: RiskAssessment[],
  activities: CpmActivity[]
): RiskAssessment[] {
  const byId = new Map(base.map((r) => [r.activity.id, r]));
  return base.map((r) => {
    const a = r.activity;
    if (a.percentComplete >= 100 || a.predecessors.length === 0) return r;

    const riskyPredecessors = a.predecessors
      .map((id) => byId.get(id))
      .filter((p): p is RiskAssessment => !!p && CASCADE_RISK_LEVELS.has(p.riskLevel));
    if (riskyPredecessors.length === 0) return r;

    const worst = riskyPredecessors.reduce((max, p) => (p.riskScore > max.riskScore ? p : max));
    const bump = worst.riskLevel === "Critical" ? 20 : 12;
    const newScore = Math.min(100, r.riskScore + bump);
    const newProbability = Math.max(r.delayProbability, Math.round(worst.delayProbability * 0.65));

    return {
      ...r,
      riskScore: newScore,
      riskLevel: riskLevelFor(newScore),
      delayProbability: newProbability,
      riskFactors: [
        ...r.riskFactors.filter((f) => f !== "No elevated risk factors detected."),
        `Depends on ${worst.activity.id} \u2014 ${worst.activity.name} (${worst.riskLevel} risk, ${worst.delayProbability}% delay probability), which would push this activity's start if it slips.`,
      ],
    };
  });
}

export function assessRisks(
  activities: CpmActivity[],
  documents: KbDocument[],
  resources: WorkforceResource[] = [],
  floatHistoryByActivity: Map<string, FloatHistoryPoint[]> = new Map(),
  settings?: ScheduleSettings,
  weatherOutlook?: WeatherOutlook
): RiskAssessment[] {
  const docsById = new Map(documents.map((d) => [d.id, d]));
  const contention = workforceContention(activities, resources);
  const completed = activities.filter((a) => a.percentComplete >= 100 && a.actualFinishIso);
  const today = todayIso();
  const workingDays = settings?.workingDays ?? [1, 2, 3, 4, 5];

  const base = activities.map((a) =>
    assessOne(a, docsById, contention, completed, floatHistoryByActivity, workingDays, today, weatherOutlook)
  );
  return cascadePredecessorRisk(base, activities);
}

export interface ScheduleSummary {
  projectFinish: string;
  projectDurationDays: number;
  criticalCount: number;
  highRiskCount: number;
  criticalRiskCount: number;
  averageFloat: number;
}

export function summarizeSchedule(cpm: CpmResult, risks: RiskAssessment[]): ScheduleSummary {
  const incomplete = cpm.activities.filter((a) => a.percentComplete < 100);
  const averageFloat = incomplete.length
    ? Math.round((incomplete.reduce((s, a) => s + a.totalFloat, 0) / incomplete.length) * 10) / 10
    : 0;
  return {
    projectFinish: cpm.projectFinish,
    projectDurationDays: cpm.projectDurationDays,
    criticalCount: cpm.activities.filter((a) => a.isCritical && a.percentComplete < 100).length,
    highRiskCount: risks.filter((r) => r.riskLevel === "High").length,
    criticalRiskCount: risks.filter((r) => r.riskLevel === "Critical").length,
    averageFloat,
  };
}

// ---------------------------------------------------------------------------
// What-if simulation — delay one activity and see the true CPM impact.
// ---------------------------------------------------------------------------

export interface WhatIfResult {
  baselineFinish: string;
  simulatedFinish: string;
  deltaDays: number;
  newlyCritical: string[];
  /** The activity the delay was applied to, and how its own metrics move. */
  activityId: string;
  baselineFloat: number;
  simulatedFloat: number;
  baselineIsCritical: boolean;
  simulatedIsCritical: boolean;
  baselineRiskScore: number;
  simulatedRiskScore: number;
  baselineDelayProbability: number;
  simulatedDelayProbability: number;
}

/**
 * Runs the delayed activity's own risk assessment before and after the
 * what-if delay, in addition to the project-level CPM impact. Delaying an
 * activity should visibly move Forecast Finish, Float, Risk Score, Delay
 * Probability, and Critical Path together — showing only the finish-date
 * delta left the other four invisible even though the engine already
 * computes them.
 */
export function simulateDelay(
  activities: ScheduleActivity[],
  settings: ScheduleSettings,
  activityId: string,
  delayDays: number,
  documents: KbDocument[] = [],
  resources: WorkforceResource[] = [],
  floatHistoryByActivity: Map<string, FloatHistoryPoint[]> = new Map(),
  weatherOutlook?: WeatherOutlook
): WhatIfResult {
  const baseline = calculateCpm(activities, settings);
  const simulated = calculateCpm(activities, settings, { [activityId]: delayDays });

  const baselineCriticalIds = new Set(baseline.activities.filter((a) => a.isCritical).map((a) => a.id));
  const newlyCritical = simulated.activities
    .filter((a) => a.isCritical && !baselineCriticalIds.has(a.id))
    .map((a) => a.name);

  const baselineRisks = assessRisks(baseline.activities, documents, resources, floatHistoryByActivity, settings, weatherOutlook);
  const simulatedRisks = assessRisks(simulated.activities, documents, resources, floatHistoryByActivity, settings, weatherOutlook);

  const baselineActivity = baseline.activities.find((a) => a.id === activityId);
  const simulatedActivity = simulated.activities.find((a) => a.id === activityId);
  const baselineRisk = baselineRisks.find((r) => r.activity.id === activityId);
  const simulatedRisk = simulatedRisks.find((r) => r.activity.id === activityId);

  return {
    baselineFinish: baseline.projectFinish,
    simulatedFinish: simulated.projectFinish,
    deltaDays: simulated.projectDurationDays - baseline.projectDurationDays,
    newlyCritical,
    activityId,
    baselineFloat: baselineActivity?.totalFloat ?? 0,
    simulatedFloat: simulatedActivity?.totalFloat ?? 0,
    baselineIsCritical: baselineActivity?.isCritical ?? false,
    simulatedIsCritical: simulatedActivity?.isCritical ?? false,
    baselineRiskScore: baselineRisk?.riskScore ?? 0,
    simulatedRiskScore: simulatedRisk?.riskScore ?? 0,
    baselineDelayProbability: baselineRisk?.delayProbability ?? 0,
    simulatedDelayProbability: simulatedRisk?.delayProbability ?? 0,
  };
}

function deterministicMitigationPlan(risk: RiskAssessment): string {
  const a = risk.activity;
  return [
    `Mitigation note \u2014 ${a.id}: ${a.name}`,
    "",
    `Risk level: ${risk.riskLevel} (score ${risk.riskScore}/100, ${risk.delayProbability}% estimated delay probability)`,
    ...risk.riskFactors.map((f) => `\u2022 ${f}`),
    "",
    a.isCritical
      ? "Recommend compressing downstream float by fast-tracking successor activities or adding a second crew shift; escalate to the scheduling lead for a formal recovery plan."
      : "Recommend monitoring weekly; convert to a formal recovery plan only if float continues to erode.",
  ].join("\n");
}

export { deterministicMitigationPlan };
