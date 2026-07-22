import { RfiRecord } from "@/lib/rfi-data";
import { SEED_PROJECT_ID } from "@/lib/project-data";
import { getDb, toDoc, fromDoc, nextSequenceValue, setSequenceValue, Doc } from "./mongodb";

const RFIS = "rfis";
const RFI_SEQ = "rfi_sequence";

let initPromise: Promise<void> | null = null;
function init(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await db.collection<Doc>(RFIS).createIndex({ projectId: 1, createdAtMs: -1 });
    })();
  }
  return initPromise;
}

/** Seeds the collection from the static demo log the first time it's empty for this project. */
export async function seedIfEmpty(seed: RfiRecord[], projectId: string = SEED_PROJECT_ID): Promise<void> {
  await init();
  const db = await getDb();
  const count = await db.collection<Doc>(RFIS).countDocuments({ projectId });
  if (count > 0) return;

  if (seed.length > 0) {
    const now = Date.now();
    await db.collection<Doc>(RFIS).insertMany(
      seed.map((r) => toDoc({ ...r, projectId, createdAtMs: now } as RfiRecord & { createdAtMs: number })) as never[]
    );
  }

  const maxSeedNum = Math.max(
    300,
    ...seed.map((r) => parseInt(r.id.replace(/\D/g, ""), 10)).filter((n) => !Number.isNaN(n))
  );
  await setSequenceValue(RFI_SEQ, maxSeedNum + 1);
}

export async function listRfis(projectId?: string): Promise<RfiRecord[]> {
  await init();
  const db = await getDb();
  const filter = projectId ? { projectId } : {};
  const docs = await db.collection<Doc>(RFIS).find(filter).sort({ createdAtMs: -1 }).toArray();
  return docs.map((d) => fromDoc<RfiRecord>(d));
}

export async function getRfi(id: string): Promise<RfiRecord | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(RFIS).findOne({ _id: id });
  return doc ? fromDoc<RfiRecord>(doc) : null;
}

async function nextRfiNumber(): Promise<string> {
  const n = await nextSequenceValue(RFI_SEQ, 300);
  return `RFI-${String(n).padStart(4, "0")}`;
}

export interface CreateRfiInput {
  projectId?: string;
  title: string;
  discipline: string;
  status?: RfiRecord["status"];
  submittedBy?: string;
  costImpact?: RfiRecord["costImpact"];
  scheduleImpact?: RfiRecord["scheduleImpact"];
  drawingDocId?: string;
  specDocId?: string;
  equipmentId?: string;
  vendorId?: string;
  area?: string;
  question?: string;
}

export async function createRfi(input: CreateRfiInput): Promise<RfiRecord> {
  await init();
  const db = await getDb();
  const id = await nextRfiNumber();
  const now = Date.now();
  const projectId = input.projectId ?? SEED_PROJECT_ID;
  const record: RfiRecord = {
    id,
    projectId,
    title: input.title,
    discipline: input.discipline,
    status: input.status ?? "Open",
    submittedBy: input.submittedBy ?? "Draft — not yet submitted",
    dateSubmitted: new Date(now).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    daysOpen: 0,
    costImpact: input.costImpact ?? "Pending review",
    scheduleImpact: input.scheduleImpact ?? "Pending review",
    drawingDocId: input.drawingDocId,
    specDocId: input.specDocId,
    equipmentId: input.equipmentId,
    vendorId: input.vendorId,
    area: input.area,
    question: input.question,
  };
  await db.collection<Doc>(RFIS).insertOne(toDoc({ ...record, createdAtMs: now } as never) as never);
  return record;
}

export type UpdateRfiInput = Partial<
  Pick<
    RfiRecord,
    | "title"
    | "discipline"
    | "status"
    | "submittedBy"
    | "costImpact"
    | "scheduleImpact"
    | "resolution"
    | "project"
    | "daysOpen"
    | "drawingDocId"
    | "specDocId"
    | "equipmentId"
    | "vendorId"
    | "area"
  >
>;

export async function updateRfi(id: string, patch: UpdateRfiInput): Promise<RfiRecord | null> {
  await init();
  const existing = await getRfi(id);
  if (!existing) return null;
  const merged: RfiRecord = { ...existing, ...patch };
  const db = await getDb();
  const { id: _id, ...rest } = merged;
  await db.collection<Doc>(RFIS).updateOne({ _id: id }, { $set: rest });
  return merged;
}

export async function deleteRfi(id: string): Promise<boolean> {
  await init();
  const db = await getDb();
  const result = await db.collection<Doc>(RFIS).deleteOne({ _id: id });
  return result.deletedCount > 0;
}
