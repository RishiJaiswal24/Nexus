import { DeviationRecord, ComplianceRun, DeviationAuditEntry, DeviationComment } from "@/lib/compliance-data";
import { SEED_PROJECT_ID } from "@/lib/project-data";
import { getDb, toDoc, fromDoc, nextSequenceValue, setSequenceValue, Doc } from "./mongodb";

const DEVIATIONS = "deviations";
const COMPLIANCE_RUNS = "complianceRuns";
const DEVIATION_SEQ = "deviation_sequence";

let initPromise: Promise<void> | null = null;
function init(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection<Doc>(DEVIATIONS).createIndex({ projectId: 1, createdAtMs: -1 }),
        db.collection<Doc>(COMPLIANCE_RUNS).createIndex({ projectId: 1, runAtMs: -1 }),
      ]);
    })();
  }
  return initPromise;
}

export async function seedIfEmpty(seed: DeviationRecord[]): Promise<void> {
  await init();
  const db = await getDb();
  const count = await db.collection<Doc>(DEVIATIONS).estimatedDocumentCount();
  if (count > 0) return;
  if (seed.length > 0) {
    const now = Date.now();
    await db.collection<Doc>(DEVIATIONS).insertMany(
      seed.map((d) =>
        toDoc({
          ...d,
          projectId: d.projectId ?? SEED_PROJECT_ID,
          recordKind: d.recordKind ?? "NCR",
          createdAtMs: now,
        } as DeviationRecord & { createdAtMs: number })
      ) as never[]
    );
  }
  const maxSeedNum = Math.max(
    0,
    ...seed.map((d) => parseInt(d.id.replace(/\D/g, ""), 10)).filter((n) => !Number.isNaN(n))
  );
  await setSequenceValue(DEVIATION_SEQ, maxSeedNum + 1);
}

export async function listDeviations(projectId?: string): Promise<DeviationRecord[]> {
  await init();
  const db = await getDb();
  const filter = projectId ? { projectId } : {};
  const docs = await db.collection<Doc>(DEVIATIONS).find(filter).sort({ createdAtMs: -1 }).toArray();
  return docs.map((d) => fromDoc<DeviationRecord>(d));
}

export async function getDeviation(id: string): Promise<DeviationRecord | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(DEVIATIONS).findOne({ _id: id });
  return doc ? fromDoc<DeviationRecord>(doc) : null;
}

function timeNow(): { now: number; label: string } {
  const now = Date.now();
  const label = new Date(now).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return { now, label };
}

function auditEntry(by: string, action: string, detail?: string): DeviationAuditEntry {
  const { now, label } = timeNow();
  return { at: label, atMs: now, by, action, detail };
}

async function nextDeviationNumber(recordKind: DeviationRecord["recordKind"] = "NCR"): Promise<string> {
  const n = await nextSequenceValue(DEVIATION_SEQ, 1);
  const prefix = recordKind === "Manual Review" ? "REV" : "NCR";
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

export interface CreateDeviationInput {
  projectId?: string;
  complianceRunId?: string;
  checkId: string;
  title: string;
  discipline: string;
  severity: DeviationRecord["severity"];
  requirementText: string;
  parameterLabel: string;
  specTitle: string;
  specSnippet: string;
  specClauseId?: string;
  specDocId?: string;
  targetTitle: string;
  targetSnippet: string;
  targetDocId?: string;
  targetKind: DeviationRecord["targetKind"];
  flaggedBy?: string;
  report?: string;
  recordKind?: DeviationRecord["recordKind"];
  findingStatus: DeviationRecord["findingStatus"];
  assessmentMethod: DeviationRecord["assessmentMethod"];
}

export async function createDeviation(input: CreateDeviationInput): Promise<DeviationRecord> {
  await init();
  const db = await getDb();
  const recordKind = input.recordKind ?? "NCR";
  const id = await nextDeviationNumber(recordKind);
  const now = Date.now();
  const flaggedBy = input.flaggedBy ?? "Unassigned reviewer";
  const record: DeviationRecord = {
    id,
    projectId: input.projectId ?? SEED_PROJECT_ID,
    complianceRunId: input.complianceRunId,
    checkId: input.checkId,
    title: input.title,
    discipline: input.discipline,
    status: recordKind === "Manual Review" ? "Under Review" : "Open",
    severity: input.severity,
    requirementText: input.requirementText,
    parameterLabel: input.parameterLabel,
    specTitle: input.specTitle,
    specClauseId: input.specClauseId,
    specDocId: input.specDocId,
    specSnippet: input.specSnippet,
    targetTitle: input.targetTitle,
    targetSnippet: input.targetSnippet,
    targetDocId: input.targetDocId,
    targetKind: input.targetKind,
    dateFlagged: new Date(now).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    flaggedBy,
    report: input.report,
    recordKind,
    findingStatus: input.findingStatus,
    assessmentMethod: input.assessmentMethod,
    comments: [],
    history: [
      auditEntry(
        flaggedBy,
        recordKind === "NCR" ? "Raised as NCR" : "Assigned for manual review",
        `Finding: ${input.findingStatus} (${input.assessmentMethod})`
      ),
    ],
  };
  await db.collection<Doc>(DEVIATIONS).insertOne(toDoc({ ...record, createdAtMs: now } as never) as never);
  return record;
}

export type UpdateDeviationInput = Partial<
  Pick<
    DeviationRecord,
    | "status"
    | "severity"
    | "resolutionNote"
    | "report"
    | "owner"
    | "reviewDecision"
    | "overriddenStatus"
    | "overrideJustification"
    | "linkedRfiId"
  >
>;

/**
 * Applies a patch and appends one audit-trail entry per field that actually
 * changed — `actor` is who's making the change (there's no auth system in
 * this app, so it's whatever name the UI has the reviewer enter). Never
 * overwrites history, only appends, so "who changed what and when" is
 * always fully reconstructable from the record itself.
 */
export async function updateDeviation(
  id: string,
  patch: UpdateDeviationInput,
  actor = "Unassigned reviewer"
): Promise<DeviationRecord | null> {
  await init();
  const existing = await getDeviation(id);
  if (!existing) return null;

  const entries: DeviationAuditEntry[] = [];
  if (patch.status && patch.status !== existing.status) {
    entries.push(auditEntry(actor, `Status changed to ${patch.status}`));
  }
  if (patch.severity && patch.severity !== existing.severity) {
    entries.push(auditEntry(actor, `Severity changed to ${patch.severity}`));
  }
  if (patch.owner !== undefined && patch.owner !== existing.owner) {
    entries.push(auditEntry(actor, patch.owner ? `Assigned to ${patch.owner}` : "Unassigned"));
  }
  if (patch.reviewDecision && patch.reviewDecision !== existing.reviewDecision) {
    const label =
      patch.reviewDecision === "Accepted"
        ? "Accepted the automated finding"
        : patch.reviewDecision === "Rejected"
        ? "Rejected the automated finding"
        : `Overrode the automated finding to "${patch.overriddenStatus ?? "?"}"`;
    entries.push(auditEntry(actor, label, patch.overrideJustification));
  }
  if (patch.resolutionNote && patch.resolutionNote !== existing.resolutionNote) {
    entries.push(auditEntry(actor, "Added resolution note", patch.resolutionNote));
  }
  if (patch.linkedRfiId && patch.linkedRfiId !== existing.linkedRfiId) {
    entries.push(auditEntry(actor, `Converted to ${patch.linkedRfiId}`));
  }

  const merged: DeviationRecord = {
    ...existing,
    ...patch,
    history: [...(existing.history ?? []), ...entries],
  };
  const db = await getDb();
  await db.collection<Doc>(DEVIATIONS).updateOne(
    { _id: id },
    {
      $set: {
        status: merged.status,
        severity: merged.severity,
        resolutionNote: merged.resolutionNote ?? null,
        report: merged.report ?? null,
        owner: merged.owner ?? null,
        reviewDecision: merged.reviewDecision ?? null,
        overriddenStatus: merged.overriddenStatus ?? null,
        overrideJustification: merged.overrideJustification ?? null,
        linkedRfiId: merged.linkedRfiId ?? null,
        history: merged.history,
      },
    }
  );
  return merged;
}

/** Appends a comment (and a matching audit entry) without touching any other field. */
export async function addDeviationComment(id: string, author: string, text: string): Promise<DeviationRecord | null> {
  await init();
  const existing = await getDeviation(id);
  if (!existing) return null;
  const { now, label } = timeNow();
  const comment: DeviationComment = {
    id: `c-${now}-${Math.random().toString(36).slice(2, 6)}`,
    author,
    text,
    at: label,
    atMs: now,
  };
  const merged: DeviationRecord = {
    ...existing,
    comments: [...(existing.comments ?? []), comment],
    history: [...(existing.history ?? []), auditEntry(author, "Added comment", text)],
  };
  const db = await getDb();
  await db
    .collection<Doc>(DEVIATIONS)
    .updateOne({ _id: id }, { $set: { comments: merged.comments, history: merged.history } });
  return merged;
}

export async function deleteDeviation(id: string): Promise<boolean> {
  await init();
  const db = await getDb();
  const result = await db.collection<Doc>(DEVIATIONS).deleteOne({ _id: id });
  return result.deletedCount > 0;
}

// --- Compliance runs (the reference-docs vs target-docs comparison record) --

export interface CreateComplianceRunInput {
  projectId: string;
  referenceDocIds: string[];
  referenceDocLabels: string[];
  targetDocIds: string[];
  targetDocLabels: string[];
  runBy?: string;
  checkCount: number;
  checks: ComplianceRun["checks"];
  previousRunId?: string;
  changeSummary?: ComplianceRun["changeSummary"];
}

export async function createComplianceRun(input: CreateComplianceRunInput): Promise<ComplianceRun> {
  await init();
  const db = await getDb();
  const now = Date.now();
  const record: ComplianceRun = {
    id: `run-${Math.random().toString(36).slice(2, 8)}`,
    projectId: input.projectId,
    referenceDocIds: input.referenceDocIds,
    referenceDocLabels: input.referenceDocLabels,
    targetDocIds: input.targetDocIds,
    targetDocLabels: input.targetDocLabels,
    runAt: new Date(now).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }),
    runAtMs: now,
    runBy: input.runBy ?? "Unassigned reviewer",
    checkCount: input.checkCount,
    checks: input.checks ?? [],
    previousRunId: input.previousRunId,
    changeSummary: input.changeSummary,
  };
  await db.collection<Doc>(COMPLIANCE_RUNS).insertOne(toDoc(record) as never);
  return record;
}

export async function listComplianceRuns(projectId: string): Promise<ComplianceRun[]> {
  await init();
  const db = await getDb();
  const docs = await db.collection<Doc>(COMPLIANCE_RUNS).find({ projectId }).sort({ runAtMs: -1 }).toArray();
  return docs.map((d) => fromDoc<ComplianceRun>(d));
}

export async function getComplianceRun(id: string): Promise<ComplianceRun | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(COMPLIANCE_RUNS).findOne({ _id: id });
  return doc ? fromDoc<ComplianceRun>(doc) : null;
}
