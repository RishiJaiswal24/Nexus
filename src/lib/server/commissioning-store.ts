import { CommissioningTestItem, CommissioningCategory, commissioningChecklist } from "@/lib/commissioning-data";
import { SEED_PROJECT_ID } from "@/lib/project-data";
import { getDb, fromDoc, Doc } from "./mongodb";
import { Document } from "mongodb";

const TESTS = "commissioningTests";

let initPromise: Promise<void> | null = null;
function init(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection<Doc>(TESTS).createIndex({ projectId: 1, code: 1 }, { unique: true }),
        db.collection<Doc>(TESTS).createIndex({ projectId: 1, equipmentId: 1 }),
        db.collection<Doc>(TESTS).createIndex({ projectId: 1, category: 1 }),
      ]);
    })();
  }
  return initPromise;
}

// A project-scoped `_id` (`${projectId}:${code}`) keeps CX-001 from
// colliding across multiple projects, which all seed from the same fixed
// checklist — `code` is what the UI and API actually key off of.
function docId(projectId: string, code: string): string {
  return `${projectId}:${code}`;
}

function toRecord(doc: Document): CommissioningTestItem {
  const rec = fromDoc<CommissioningTestItem & { code: string; projectId: string }>(doc);
  return { ...rec, id: doc.code };
}

export async function seedIfEmpty(
  seed: CommissioningTestItem[] = commissioningChecklist,
  projectId: string = SEED_PROJECT_ID
): Promise<void> {
  await init();
  const db = await getDb();
  const count = await db.collection<Doc>(TESTS).countDocuments({ projectId });
  if (count > 0) return;
  if (seed.length === 0) return;

  const now = Date.now();
  await db.collection<Doc>(TESTS).insertMany(
    seed.map((item) => ({
      _id: docId(projectId, item.id),
      code: item.id,
      projectId,
      category: item.category,
      title: item.title,
      standardRef: item.standardRef,
      description: item.description,
      acceptanceCriteria: item.acceptanceCriteria,
      status: item.status,
      retestCount: item.retestCount,
      testedBy: item.testedBy ?? null,
      testedDateIso: item.testedDateIso ?? null,
      notes: item.notes ?? null,
      equipmentId: item.equipmentId ?? null,
      subsystemId: item.subsystemId ?? null,
      blockedReason: null,
      createdAtMs: now,
    })) as never[]
  );
}

export async function listTests(projectId: string = SEED_PROJECT_ID): Promise<CommissioningTestItem[]> {
  await init();
  const db = await getDb();
  const docs = await db.collection<Doc>(TESTS).find({ projectId }).sort({ code: 1 }).toArray();
  return docs.map(toRecord);
}

export async function getTest(code: string, projectId: string = SEED_PROJECT_ID): Promise<CommissioningTestItem | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(TESTS).findOne({ _id: docId(projectId, code) });
  return doc ? toRecord(doc) : null;
}

export type UpdateTestInput = Partial<
  Pick<CommissioningTestItem, "status" | "retestCount" | "testedBy" | "testedDateIso" | "notes">
>;

export async function updateTest(
  code: string,
  patch: UpdateTestInput,
  projectId: string = SEED_PROJECT_ID
): Promise<CommissioningTestItem | null> {
  await init();
  const existing = await getTest(code, projectId);
  if (!existing) return null;
  const merged: CommissioningTestItem = { ...existing, ...patch };
  const db = await getDb();
  await db.collection<Doc>(TESTS).updateOne(
    { _id: docId(projectId, code) },
    {
      $set: {
        status: merged.status,
        retestCount: merged.retestCount,
        testedBy: merged.testedBy ?? null,
        testedDateIso: merged.testedDateIso ?? null,
        notes: merged.notes ?? null,
      },
    }
  );
  return merged;
}

export async function resetChecklist(projectId: string = SEED_PROJECT_ID): Promise<CommissioningTestItem[]> {
  await init();
  const db = await getDb();
  await db.collection<Doc>(TESTS).deleteMany({ projectId });
  await seedIfEmpty(commissioningChecklist, projectId);
  return listTests(projectId);
}

/** Sets or clears the cross-module block reason on every test tied to a
 * given equipment id, within one project. Returns the codes that changed. */
export async function setBlockedReasonForEquipment(
  projectId: string,
  equipmentId: string,
  reason: string | null
): Promise<string[]> {
  await init();
  const db = await getDb();
  const docs = await db
    .collection<Doc>(TESTS)
    .find({ projectId, equipmentId }, { projection: { code: 1 } })
    .toArray();
  await db.collection<Doc>(TESTS).updateMany({ projectId, equipmentId }, { $set: { blockedReason: reason } });
  return docs.map((d) => d.code as string);
}

/** Sets or clears the cross-module block reason on every test in a given
 * discipline/category, within one project — used for signals (like an NCR)
 * that aren't tagged to specific equipment, only a discipline. */
export async function setBlockedReasonForCategory(
  projectId: string,
  category: string,
  reason: string | null
): Promise<string[]> {
  await init();
  const db = await getDb();
  const docs = await db
    .collection<Doc>(TESTS)
    .find({ projectId, category }, { projection: { code: 1 } })
    .toArray();
  await db.collection<Doc>(TESTS).updateMany({ projectId, category }, { $set: { blockedReason: reason } });
  return docs.map((d) => d.code as string);
}
