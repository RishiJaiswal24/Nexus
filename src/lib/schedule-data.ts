export type ActivityCategory =
  | "Design"
  | "Procurement"
  | "Construction"
  | "Testing"
  | "Commissioning";

export type RiskLevel = "Low" | "Medium" | "High" | "Critical";

export type ScheduleSource = "Manual" | "Primavera P6" | "MS Project";

/** A named schedule (Master, Civil, Mechanical, Electrical, Procurement,
 * Commissioning, ...) within a project. Activities carry a `scheduleId`
 * pointing back here — the CPM/risk engine only ever analyzes the
 * activities belonging to whichever schedule(s) are selected, instead of
 * assuming there's one Gantt for the whole project. */
export interface Schedule {
  id: string;
  projectId: string;
  name: string;
  source: ScheduleSource;
  importedAtMs?: number;
  createdAtMs: number;
}

export const standardScheduleNames = [
  "Master Schedule",
  "Civil",
  "Mechanical",
  "Electrical",
  "Procurement",
  "Commissioning",
] as const;

export interface ScheduleActivity {
  id: string;
  scheduleId?: string;
  name: string;
  discipline: string;
  category: ActivityCategory;
  /** Planned duration in calendar (or working, per project calendar) days. */
  durationDays: number;
  /** Activity IDs that must finish before this one can start (finish-to-start). */
  predecessors: string[];
  percentComplete: number;
  /** Exposed to weather (site/yard work) vs. indoor/procurement activity. */
  outdoor: boolean;
  /** Crew/trade pool this activity draws from, for workforce contention checks. */
  trade: string;
  /** Links this activity to a Module 1 KB document so lead-time / spec facts can be cross-checked. */
  linkedDocId?: string;
  notes?: string;
  /** Actual date the activity started on site, entered by a scheduler/PM. Drives the "as-built" schedule and progress-variance risk factor. */
  actualStartIso?: string;
  /** Actual date the activity finished on site. Present once the activity is truly complete. */
  actualFinishIso?: string;
}

// ---------------------------------------------------------------------------
// Project schedule settings — replaces the old hardcoded anchor date. A real
// project has a notice-to-proceed date, a contractual target completion, and
// a calendar (which days of the week actually count as working days).
// ---------------------------------------------------------------------------

export type CalendarType = "7-day" | "5-day" | "6-day";

export interface ScheduleSettings {
  /** Day-zero for the CPM forward pass (project start / notice-to-proceed). ISO yyyy-mm-dd. */
  projectStartIso: string;
  /** Contractual/target completion date, ISO yyyy-mm-dd. Optional — used to show schedule variance. */
  targetCompletionIso: string | null;
  /** Which calendar governs working-day counting. */
  calendar: CalendarType;
  /** 0 (Sun) - 6 (Sat) indices that count as working days. Derived from `calendar` by default but independently editable. */
  workingDays: number[];
  /** Project site latitude, for live weather-forecast lookups. Optional — falls back to the seasonal heuristic when unset. */
  siteLat: number | null;
  /** Project site longitude, for live weather-forecast lookups. Optional — falls back to the seasonal heuristic when unset. */
  siteLon: number | null;
  /** Human-readable label for the site location (e.g. "Ashburn, VA"), shown next to the weather source in the UI. */
  siteLabel: string | null;
}

export const DEFAULT_WORKING_DAYS: Record<CalendarType, number[]> = {
  "7-day": [0, 1, 2, 3, 4, 5, 6],
  "6-day": [1, 2, 3, 4, 5, 6],
  "5-day": [1, 2, 3, 4, 5],
};

// No hardcoded project start — a scheduler configures this the first time
// they open the module. Kept here only as the fallback used until settings
// are saved server-side.
export const defaultScheduleSettings: ScheduleSettings = {
  projectStartIso: new Date().toISOString().slice(0, 10),
  targetCompletionIso: null,
  calendar: "5-day",
  workingDays: DEFAULT_WORKING_DAYS["5-day"],
  siteLat: null,
  siteLon: null,
  siteLabel: null,
};

// ---------------------------------------------------------------------------
// Workforce availability — real crew capacity per trade, editable by a
// scheduler, instead of a hardcoded capacity constant.
// ---------------------------------------------------------------------------

export interface WorkforceResource {
  id: string;
  trade: string;
  /** Number of crews of this trade available to the project. */
  availableCrews: number;
  shift: "Day" | "Swing" | "Night";
  /** Date this capacity is available from, ISO yyyy-mm-dd. */
  availabilityDateIso: string;
  /** Crews already committed elsewhere (not available for this project's contention math). */
  currentAllocation: number;
}

/** Fallback capacity used only when a trade has no resource record yet. */
export const defaultTradeCapacity = 2;

export type RiskLogStatus = "Open" | "Mitigating" | "Resolved" | "Accepted";

/** A schedule risk a scheduler has escalated out of the live scan and into the tracked log. */
export interface RiskLogRecord {
  id: string;
  activityId: string;
  activityName: string;
  discipline: string;
  status: RiskLogStatus;
  riskLevel: RiskLevel;
  riskScore: number;
  riskFactors: string[];
  startDate: string;
  finishDate: string;
  totalFloat: number;
  dateFlagged: string;
  flaggedBy: string;
  mitigationPlan?: string;
  resolutionNote?: string;
}

// No seed risk-log entries — this log is real and starts empty. It only
// ever contains risks a scheduler actually escalated out of a live CPM
// scan. Kept as an exported (empty) array so the `seedIfEmpty` call sites
// elsewhere in the app keep working — seeding with an empty array is
// simply a no-op.
export const seedRiskLog: RiskLogRecord[] = [];

// No seed schedule — activities are real records a scheduler creates
// through the module UI (or the /api/schedule/activities API), persisted
// server-side alongside the risk log. Kept as an exported (empty) array so
// existing call sites keep working.
export const seedActivities: ScheduleActivity[] = [];
