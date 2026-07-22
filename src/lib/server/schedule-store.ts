import {
  RiskLogRecord,
  ScheduleActivity,
  ActivityCategory,
  ScheduleSettings,
  CalendarType,
  DEFAULT_WORKING_DAYS,
  defaultScheduleSettings,
  WorkforceResource,
  Schedule,
  ScheduleSource,
  standardScheduleNames,
} from "@/lib/schedule-data";
import { SEED_PROJECT_ID } from "@/lib/project-data";
import { getDb, toDoc, fromDoc, nextSequenceValue, setSequenceValue, Doc } from "./mongodb";

const ACTIVITIES = "scheduleActivities";
const RISKS = "scheduleRisks";
const SETTINGS = "scheduleSettings";
const RESOURCES = "scheduleResources";
const FLOAT_HISTORY = "scheduleFloatHistory";
const SCHEDULES = "schedules";

const ACTIVITY_SEQ = "schedule_activity_sequence";
const RISK_SEQ = "schedule_risk_sequence";
const RESOURCE_SEQ = "schedule_resource_sequence";

const SETTINGS_ID = "settings";

let initPromise: Promise<void> | null = null;
function init(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection<Doc>(ACTIVITIES).createIndex({ projectId: 1, scheduleId: 1, createdAtMs: 1 }),
        db.collection<Doc>(RISKS).createIndex({ projectId: 1, createdAtMs: -1 }),
        db.collection<Doc>(RISKS).createIndex({ activityId: 1, status: 1, createdAtMs: -1 }),
        db.collection<Doc>(RESOURCES).createIndex({ createdAtMs: 1 }),
        db.collection<Doc>(FLOAT_HISTORY).createIndex({ activityId: 1, capturedAtMs: 1 }),
        db.collection<Doc>(SCHEDULES).createIndex({ projectId: 1, createdAtMs: 1 }),
      ]);
    })();
  }
  return initPromise;
}

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------

/** Lists activities for a project, optionally narrowed to one or more
 * schedules (the Schedule module's picker) — analysis only ever runs on
 * what's returned here, never the whole collection. */
export async function listActivities(projectId?: string, scheduleIds?: string[]): Promise<ScheduleActivity[]> {
  await init();
  const db = await getDb();
  const filter: Record<string, unknown> = {};
  if (projectId) filter.projectId = projectId;
  if (projectId && scheduleIds && scheduleIds.length > 0) filter.scheduleId = { $in: scheduleIds };
  const docs = await db.collection<Doc>(ACTIVITIES).find(filter).sort({ createdAtMs: 1 }).toArray();
  return docs.map((d) => fromDoc<ScheduleActivity>(d));
}

async function nextActivityNumber(): Promise<string> {
  const n = await nextSequenceValue(ACTIVITY_SEQ, 10, 10);
  return `A${String(n).padStart(3, "0")}`;
}

export interface CreateActivityInput {
  projectId?: string;
  scheduleId?: string;
  name: string;
  discipline: string;
  category: ActivityCategory;
  durationDays: number;
  predecessors: string[];
  percentComplete?: number;
  outdoor?: boolean;
  trade: string;
  linkedDocId?: string;
  notes?: string;
  actualStartIso?: string;
  actualFinishIso?: string;
  /** Only used by CSV/XLSX import to preserve the imported Activity ID. Ignored otherwise. */
  id?: string;
}

export async function createActivity(input: CreateActivityInput): Promise<ScheduleActivity> {
  await init();
  const db = await getDb();
  const id = input.id ?? (await nextActivityNumber());
  const projectId = input.projectId ?? SEED_PROJECT_ID;
  const record: ScheduleActivity = {
    id,
    scheduleId: input.scheduleId,
    name: input.name,
    discipline: input.discipline,
    category: input.category,
    durationDays: input.durationDays,
    predecessors: input.predecessors,
    percentComplete: input.percentComplete ?? 0,
    outdoor: input.outdoor ?? false,
    trade: input.trade,
    linkedDocId: input.linkedDocId,
    notes: input.notes,
    actualStartIso: input.actualStartIso,
    actualFinishIso: input.actualFinishIso,
  };
  await db.collection<Doc>(ACTIVITIES).insertOne(toDoc({ ...record, projectId, createdAtMs: Date.now() } as never) as never);
  return record;
}

/**
 * Bulk create/update from CSV/XLSX import. Rows that match an existing
 * activity ID are updated in place (so re-importing an updated progress
 * export is idempotent); unmatched rows are created fresh. Returns the
 * created/updated records in input order plus any row-level errors.
 */
export interface ImportActivityRow {
  id?: string;
  name: string;
  discipline?: string;
  category?: ActivityCategory;
  durationDays: number;
  predecessors: string[];
  percentComplete?: number;
  trade?: string;
  actualStartIso?: string;
  actualFinishIso?: string;
}

export async function importActivities(
  rows: ImportActivityRow[],
  projectId?: string,
  scheduleId?: string
): Promise<{ record: ScheduleActivity; created: boolean }[]> {
  const results: { record: ScheduleActivity; created: boolean }[] = [];
  for (const row of rows) {
    const existing = row.id ? await getActivity(row.id) : null;
    if (existing) {
      const updated = (await updateActivity(existing.id, {
        name: row.name,
        discipline: row.discipline ?? existing.discipline,
        category: row.category ?? existing.category,
        durationDays: row.durationDays,
        predecessors: row.predecessors,
        percentComplete: row.percentComplete ?? existing.percentComplete,
        trade: row.trade ?? existing.trade,
        actualStartIso: row.actualStartIso ?? existing.actualStartIso,
        actualFinishIso: row.actualFinishIso ?? existing.actualFinishIso,
      }))!;
      results.push({ record: updated, created: false });
    } else {
      const created = await createActivity({
        id: row.id,
        projectId,
        scheduleId,
        name: row.name,
        discipline: row.discipline ?? "Unassigned",
        category: row.category ?? "Construction",
        durationDays: row.durationDays,
        predecessors: row.predecessors,
        percentComplete: row.percentComplete ?? 0,
        trade: row.trade ?? "General labor",
        actualStartIso: row.actualStartIso,
        actualFinishIso: row.actualFinishIso,
      });
      results.push({ record: created, created: true });
    }
  }
  return results;
}

export type UpdateActivityInput = Partial<
  Pick<
    ScheduleActivity,
    | "name"
    | "discipline"
    | "category"
    | "durationDays"
    | "predecessors"
    | "percentComplete"
    | "outdoor"
    | "trade"
    | "linkedDocId"
    | "notes"
    | "actualStartIso"
    | "actualFinishIso"
  >
>;

export async function getActivity(id: string): Promise<ScheduleActivity | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(ACTIVITIES).findOne({ _id: id });
  return doc ? fromDoc<ScheduleActivity>(doc) : null;
}

export async function updateActivity(id: string, patch: UpdateActivityInput): Promise<ScheduleActivity | null> {
  await init();
  const existing = await getActivity(id);
  if (!existing) return null;
  const merged: ScheduleActivity = { ...existing, ...patch };
  const db = await getDb();
  const { id: _id, scheduleId, ...rest } = merged;
  await db.collection<Doc>(ACTIVITIES).updateOne({ _id: id }, { $set: rest });
  return merged;
}

export async function deleteActivity(id: string): Promise<boolean> {
  await init();
  const db = await getDb();
  const result = await db.collection<Doc>(ACTIVITIES).deleteOne({ _id: id });
  return result.deletedCount > 0;
}

// ---------------------------------------------------------------------------
// Risk log
// ---------------------------------------------------------------------------

export async function seedIfEmpty(seed: RiskLogRecord[]): Promise<void> {
  await init();
  const db = await getDb();
  const count = await db.collection<Doc>(RISKS).estimatedDocumentCount();
  if (count > 0) return;

  if (seed.length > 0) {
    const now = Date.now();
    await db.collection<Doc>(RISKS).insertMany(
      seed.map((r) => toDoc({ ...r, projectId: SEED_PROJECT_ID, createdAtMs: now } as RiskLogRecord & { createdAtMs: number })) as never[]
    );
  }

  const maxSeedNum = Math.max(0, ...seed.map((r) => parseInt(r.id.replace(/\D/g, ""), 10)).filter((n) => !Number.isNaN(n)));
  await setSequenceValue(RISK_SEQ, maxSeedNum + 1);
}

export async function listRisks(projectId?: string): Promise<RiskLogRecord[]> {
  await init();
  const db = await getDb();
  const filter = projectId ? { projectId } : {};
  const docs = await db.collection<Doc>(RISKS).find(filter).sort({ createdAtMs: -1 }).toArray();
  return docs.map((d) => fromDoc<RiskLogRecord>(d));
}

export async function getRisk(id: string): Promise<RiskLogRecord | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(RISKS).findOne({ _id: id });
  return doc ? fromDoc<RiskLogRecord>(doc) : null;
}

/**
 * The active (not yet Resolved/Accepted) risk log entry for a given
 * activity, if one already exists. Used to keep "Escalate to risk log"
 * idempotent server-side — the UI already disables the button once an
 * activity is flagged, but that alone doesn't stop a second tab, a retried
 * request, or a stale page from creating a duplicate entry for the same
 * activity.
 */
export async function findActiveRiskForActivity(activityId: string): Promise<RiskLogRecord | null> {
  await init();
  const db = await getDb();
  const doc = await db
    .collection<Doc>(RISKS)
    .find({ activityId, status: { $in: ["Open", "Mitigating"] } })
    .sort({ createdAtMs: -1 })
    .limit(1)
    .next();
  return doc ? fromDoc<RiskLogRecord>(doc) : null;
}

async function nextRiskNumber(): Promise<string> {
  const n = await nextSequenceValue(RISK_SEQ, 1);
  return `RISK-${String(n).padStart(4, "0")}`;
}

export interface CreateRiskInput {
  projectId?: string;
  activityId: string;
  activityName: string;
  discipline: string;
  riskLevel: RiskLogRecord["riskLevel"];
  riskScore: number;
  riskFactors: string[];
  startDate: string;
  finishDate: string;
  totalFloat: number;
  flaggedBy?: string;
  mitigationPlan?: string;
}

export async function createRisk(input: CreateRiskInput): Promise<RiskLogRecord> {
  await init();
  const db = await getDb();
  const id = await nextRiskNumber();
  const now = Date.now();
  const projectId = input.projectId ?? SEED_PROJECT_ID;
  const record: RiskLogRecord = {
    id,
    activityId: input.activityId,
    activityName: input.activityName,
    discipline: input.discipline,
    status: "Open",
    riskLevel: input.riskLevel,
    riskScore: input.riskScore,
    riskFactors: input.riskFactors,
    startDate: input.startDate,
    finishDate: input.finishDate,
    totalFloat: input.totalFloat,
    dateFlagged: new Date(now).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    flaggedBy: input.flaggedBy ?? "Unassigned scheduler",
    mitigationPlan: input.mitigationPlan,
  };
  await db.collection<Doc>(RISKS).insertOne(toDoc({ ...record, projectId, createdAtMs: now } as never) as never);
  return record;
}

export type UpdateRiskInput = Partial<Pick<RiskLogRecord, "status" | "resolutionNote" | "mitigationPlan">>;

export async function updateRisk(id: string, patch: UpdateRiskInput): Promise<RiskLogRecord | null> {
  await init();
  const existing = await getRisk(id);
  if (!existing) return null;
  const merged: RiskLogRecord = { ...existing, ...patch };
  const db = await getDb();
  await db.collection<Doc>(RISKS).updateOne(
    { _id: id },
    { $set: { status: merged.status, resolutionNote: merged.resolutionNote ?? null, mitigationPlan: merged.mitigationPlan ?? null } }
  );
  return merged;
}

export async function deleteRisk(id: string): Promise<boolean> {
  await init();
  const db = await getDb();
  const result = await db.collection<Doc>(RISKS).deleteOne({ _id: id });
  return result.deletedCount > 0;
}

// ---------------------------------------------------------------------------
// Schedule settings — project start date, target completion, calendar, and
// working days. A single document. Falls back to defaultScheduleSettings
// (today's date, no target, 5-day calendar) until a scheduler saves one.
// ---------------------------------------------------------------------------

export async function getSettings(): Promise<ScheduleSettings> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(SETTINGS).findOne({ _id: SETTINGS_ID });
  if (!doc) return defaultScheduleSettings;
  return {
    projectStartIso: doc.projectStartIso,
    targetCompletionIso: doc.targetCompletionIso ?? null,
    calendar: doc.calendar as CalendarType,
    workingDays: doc.workingDays as number[],
    siteLat: doc.siteLat ?? null,
    siteLon: doc.siteLon ?? null,
    siteLabel: doc.siteLabel ?? null,
  };
}

export async function updateSettings(patch: Partial<ScheduleSettings>): Promise<ScheduleSettings> {
  await init();
  const current = await getSettings();
  const merged: ScheduleSettings = { ...current, ...patch };
  // Keep workingDays in sync with the calendar unless the caller explicitly
  // overrode workingDays in the same request.
  if (patch.calendar && !patch.workingDays) {
    merged.workingDays = DEFAULT_WORKING_DAYS[patch.calendar];
  }
  const db = await getDb();
  await db.collection<Doc>(SETTINGS).updateOne({ _id: SETTINGS_ID }, { $set: merged }, { upsert: true });
  return merged;
}

// ---------------------------------------------------------------------------
// Workforce resources — real crew capacity per trade.
// ---------------------------------------------------------------------------

export async function listResources(): Promise<WorkforceResource[]> {
  await init();
  const db = await getDb();
  const docs = await db.collection<Doc>(RESOURCES).find().sort({ createdAtMs: 1 }).toArray();
  return docs.map((d) => fromDoc<WorkforceResource>(d));
}

async function nextResourceNumber(): Promise<string> {
  const n = await nextSequenceValue(RESOURCE_SEQ, 1);
  return `RES-${String(n).padStart(3, "0")}`;
}

export interface CreateResourceInput {
  trade: string;
  availableCrews: number;
  shift: WorkforceResource["shift"];
  availabilityDateIso: string;
  currentAllocation?: number;
}

export async function createResource(input: CreateResourceInput): Promise<WorkforceResource> {
  await init();
  const db = await getDb();
  const id = await nextResourceNumber();
  const record: WorkforceResource = {
    id,
    trade: input.trade,
    availableCrews: input.availableCrews,
    shift: input.shift,
    availabilityDateIso: input.availabilityDateIso,
    currentAllocation: input.currentAllocation ?? 0,
  };
  await db.collection<Doc>(RESOURCES).insertOne(toDoc({ ...record, createdAtMs: Date.now() } as never) as never);
  return record;
}

export type UpdateResourceInput = Partial<
  Pick<WorkforceResource, "trade" | "availableCrews" | "shift" | "availabilityDateIso" | "currentAllocation">
>;

export async function updateResource(id: string, patch: UpdateResourceInput): Promise<WorkforceResource | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(RESOURCES).findOne({ _id: id });
  if (!doc) return null;
  const existing = fromDoc<WorkforceResource>(doc);
  const merged: WorkforceResource = { ...existing, ...patch };
  await db.collection<Doc>(RESOURCES).updateOne(
    { _id: id },
    {
      $set: {
        trade: merged.trade,
        availableCrews: merged.availableCrews,
        shift: merged.shift,
        availabilityDateIso: merged.availabilityDateIso,
        currentAllocation: merged.currentAllocation,
      },
    }
  );
  return merged;
}

export async function deleteResource(id: string): Promise<boolean> {
  await init();
  const db = await getDb();
  const result = await db.collection<Doc>(RESOURCES).deleteOne({ _id: id });
  return result.deletedCount > 0;
}

// ---------------------------------------------------------------------------
// Float history — periodic snapshots of each activity's total float, used to
// derive a float-erosion-rate risk signal (float draining faster than
// expected is an early predictor of a slip, independent of it going negative
// yet).
// ---------------------------------------------------------------------------

export interface FloatSnapshotInput {
  activityId: string;
  totalFloat: number;
}

export async function recordFloatSnapshots(snapshots: FloatSnapshotInput[]): Promise<void> {
  await init();
  const db = await getDb();
  const now = Date.now();
  // Avoid piling up redundant rows if the page is refreshed repeatedly in
  // quick succession — only snapshot an activity once per rolling hour.
  const cutoff = now - 60 * 60 * 1000;
  for (const s of snapshots) {
    const recentCount = await db.collection<Doc>(FLOAT_HISTORY).countDocuments({ activityId: s.activityId, capturedAtMs: { $gt: cutoff } });
    if (recentCount > 0) continue;
    await db.collection<Doc>(FLOAT_HISTORY).insertOne({ activityId: s.activityId, totalFloat: s.totalFloat, capturedAtMs: now } as never);
  }
}

export interface FloatHistoryPoint {
  totalFloat: number;
  capturedAtMs: number;
}

/** Earliest-to-latest float snapshots for one activity within the lookback window. */
export async function getFloatHistory(activityId: string, lookbackDays = 30): Promise<FloatHistoryPoint[]> {
  await init();
  const db = await getDb();
  const since = Date.now() - lookbackDays * 24 * 60 * 60 * 1000;
  const docs = await db
    .collection<Doc>(FLOAT_HISTORY)
    .find({ activityId, capturedAtMs: { $gte: since } }, { projection: { totalFloat: 1, capturedAtMs: 1, _id: 0 } })
    .sort({ capturedAtMs: 1 })
    .toArray();
  return docs as unknown as FloatHistoryPoint[];
}

// --- Named schedules (Master, Civil, Mechanical, ...) -----------------------

export async function createSchedule(input: { projectId: string; name: string; source?: ScheduleSource }): Promise<Schedule> {
  await init();
  const db = await getDb();
  const id = `sched-${Math.random().toString(36).slice(2, 8)}`;
  const now = Date.now();
  const record: Schedule = {
    id,
    projectId: input.projectId,
    name: input.name,
    source: input.source ?? "Manual",
    createdAtMs: now,
  };
  await db.collection<Doc>(SCHEDULES).insertOne(toDoc(record) as never);
  return record;
}

/** Lists a project's named schedules, auto-creating the standard EPC set
 * (Master/Civil/Mechanical/Electrical/Procurement/Commissioning) the first
 * time a project is opened so the picker is never empty on day one. */
export async function listSchedules(projectId: string): Promise<Schedule[]> {
  await init();
  const db = await getDb();
  const existing = await db.collection<Doc>(SCHEDULES).find({ projectId }).sort({ createdAtMs: 1 }).toArray();
  if (existing.length > 0) return existing.map((d) => fromDoc<Schedule>(d));

  const created: Schedule[] = [];
  for (const name of standardScheduleNames) {
    created.push(await createSchedule({ projectId, name }));
  }
  return created;
}

export async function getSchedule(id: string): Promise<Schedule | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(SCHEDULES).findOne({ _id: id });
  return doc ? fromDoc<Schedule>(doc) : null;
}
