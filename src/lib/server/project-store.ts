import { Project, Package, EquipmentNode, VendorRef, SEED_PROJECT_ID, defaultDisciplines } from "@/lib/project-data";
import { getDb, toDoc, fromDoc, Doc } from "./mongodb";

// Collections live in the shared Mongo database (see mongodb.ts). This is
// deliberately the *first* store any request should be able to reach,
// since every other collection now carries a projectId FK back here.
const PROJECTS = "projects";
const PACKAGES = "packages";
const VENDOR_REFS = "vendorRefs";
const EQUIPMENT_NODES = "equipmentNodes";

let initPromise: Promise<void> | null = null;

/** Ensures indexes exist and the demo project is seeded. Runs once per
 * server process (memoized), same spirit as the old lazy `getDb()`. */
function init(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection<Doc>(PROJECTS).createIndex({ createdAtMs: -1 }),
        db.collection<Doc>(PACKAGES).createIndex({ projectId: 1, createdAtMs: -1 }),
        db.collection<Doc>(VENDOR_REFS).createIndex({ projectId: 1 }),
        db.collection<Doc>(EQUIPMENT_NODES).createIndex({ projectId: 1 }),
      ]);
      await seedDemoProject();
    })();
  }
  return initPromise;
}

/** Ensures a demo project exists at SEED_PROJECT_ID so legacy/unscoped
 * records (see other stores' `?? SEED_PROJECT_ID` defaults) always resolve
 * to a real project rather than a dangling id. */
async function seedDemoProject(): Promise<void> {
  const db = await getDb();
  const existing = await db.collection<Doc>(PROJECTS).findOne({ _id: SEED_PROJECT_ID });
  if (existing) return;
  const now = Date.now();
  const project: Project = {
    id: SEED_PROJECT_ID,
    name: "Meridian Data Center Campus",
    code: "MDC-01",
    client: "Meridian Digital Infrastructure",
    location: "Ashburn, VA",
    contractType: "EPC",
    status: "Active",
    startDateIso: "2025-02-01",
    targetCompletionIso: "2026-11-30",
    disciplines: defaultDisciplines,
    areas: ["White Space A", "White Space B", "Electrical Yard", "Central Plant", "MDF/IDF"],
    createdAtMs: now,
  };
  await db.collection<Doc>(PROJECTS).insertOne(toDoc(project) as never);
}

export async function listProjects(): Promise<Project[]> {
  await init();
  const db = await getDb();
  const docs = await db.collection<Doc>(PROJECTS).find().sort({ createdAtMs: -1 }).toArray();
  return docs.map((d) => fromDoc<Project>(d));
}

export async function getProject(id: string): Promise<Project | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(PROJECTS).findOne({ _id: id });
  return doc ? fromDoc<Project>(doc) : null;
}

export async function createProject(input: Omit<Project, "id" | "createdAtMs">): Promise<Project> {
  await init();
  const db = await getDb();
  const id = `proj-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36)}`;
  const createdAtMs = Date.now();
  const record: Project = {
    ...input,
    disciplines: input.disciplines ?? defaultDisciplines,
    areas: input.areas ?? [],
    id,
    createdAtMs,
  };
  await db.collection<Doc>(PROJECTS).insertOne(toDoc(record) as never);
  return record;
}

export async function updateProject(
  id: string,
  patch: Partial<Omit<Project, "id" | "createdAtMs">>
): Promise<Project | null> {
  await init();
  const existing = await getProject(id);
  if (!existing) return null;
  const next: Project = { ...existing, ...patch };
  const db = await getDb();
  const { id: _id, ...rest } = next;
  await db.collection<Doc>(PROJECTS).updateOne({ _id: id }, { $set: rest });
  return next;
}

export async function deleteProject(id: string): Promise<void> {
  await init();
  const db = await getDb();
  await db.collection<Doc>(PROJECTS).deleteOne({ _id: id });
}

// --- Packages ---------------------------------------------------------------

export async function listPackages(projectId: string): Promise<Package[]> {
  await init();
  const db = await getDb();
  const docs = await db
    .collection<Doc>(PACKAGES)
    .find({ projectId })
    .sort({ createdAtMs: -1 })
    .toArray();
  return docs.map((d) => fromDoc<Package>(d));
}

export async function createPackage(input: Omit<Package, "id" | "createdAtMs">): Promise<Package> {
  await init();
  const db = await getDb();
  const id = `pkg-${Math.random().toString(36).slice(2, 8)}`;
  const record: Package = { ...input, vendorIds: input.vendorIds ?? [], id, createdAtMs: Date.now() };
  await db.collection<Doc>(PACKAGES).insertOne(toDoc(record) as never);
  return record;
}

// --- Vendor refs -------------------------------------------------------------

export async function listVendorRefs(projectId: string): Promise<VendorRef[]> {
  await init();
  const db = await getDb();
  const docs = await db.collection<Doc>(VENDOR_REFS).find({ projectId }).toArray();
  return docs.map((d) => fromDoc<VendorRef>(d));
}

export async function upsertVendorRef(input: VendorRef): Promise<VendorRef> {
  await init();
  const db = await getDb();
  const { id, ...rest } = input;
  await db.collection<Doc>(VENDOR_REFS).updateOne({ _id: id }, { $set: rest }, { upsert: true });
  return input;
}

// --- Equipment / Subsystem tree ---------------------------------------------

export async function listEquipmentNodes(projectId: string): Promise<EquipmentNode[]> {
  await init();
  const db = await getDb();
  const docs = await db.collection<Doc>(EQUIPMENT_NODES).find({ projectId }).toArray();
  return docs.map((d) => fromDoc<EquipmentNode>(d));
}

/** Seeds a project's equipment/subsystem tree from a fixed list of nodes
 * (ids included) — idempotent, so calling this on every page load is safe.
 * Used by Commissioning to seed the standard tree its checklist references. */
export async function seedEquipmentNodes(
  projectId: string,
  nodes: Array<{ id: string; parentId?: string; tag: string; name: string; kind: "Subsystem" | "Equipment"; area?: string }>
): Promise<void> {
  await init();
  const db = await getDb();
  if (nodes.length === 0) return;
  const ops = nodes.map((n) => ({
    updateOne: {
      filter: { _id: n.id },
      update: {
        $setOnInsert: {
          projectId,
          parentId: n.parentId ?? undefined,
          tag: n.tag,
          name: n.name,
          kind: n.kind,
          area: n.area ?? undefined,
          packageId: undefined,
          vendorId: undefined,
        },
      },
      upsert: true,
    },
  }));
  await db.collection<Doc>(EQUIPMENT_NODES).bulkWrite(ops as never);
}

export async function createEquipmentNode(input: Omit<EquipmentNode, "id">): Promise<EquipmentNode> {
  await init();
  const db = await getDb();
  const id = `eq-${Math.random().toString(36).slice(2, 8)}`;
  const record: EquipmentNode = { ...input, id };
  await db.collection<Doc>(EQUIPMENT_NODES).insertOne(toDoc(record) as never);
  return record;
}

/** Exposed so other stores' code can reference the seed project id without
 * importing it from project-data directly (keeps "who owns the seed" in
 * one place). */
export { SEED_PROJECT_ID };
