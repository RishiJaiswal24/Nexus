import {
  SupplierRecord,
  ShipmentRecord,
  SupplierTier,
  FinancialRisk,
  ShipmentStatus,
  SupplierCapacity,
} from "@/lib/supply-chain-data";
import { SEED_PROJECT_ID } from "@/lib/project-data";
import { getDb, toDoc, fromDoc, nextSequenceValue, Doc } from "./mongodb";

const SUPPLIERS = "supplySuppliers";
const SHIPMENTS = "supplyShipments";
const SUPPLIER_SEQ = "supply_supplier_sequence";
const SHIPMENT_SEQ = "supply_shipment_sequence";

let initPromise: Promise<void> | null = null;
function init(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection<Doc>(SUPPLIERS).createIndex({ projectId: 1, createdAtMs: -1 }),
        db.collection<Doc>(SHIPMENTS).createIndex({ projectId: 1, createdAtMs: -1 }),
      ]);
    })();
  }
  return initPromise;
}

function todayLabel(): string {
  return new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------

export async function listSuppliers(projectId?: string): Promise<SupplierRecord[]> {
  await init();
  const db = await getDb();
  const filter = projectId ? { projectId } : {};
  const docs = await db.collection<Doc>(SUPPLIERS).find(filter).sort({ createdAtMs: -1 }).toArray();
  return docs.map((d) => fromDoc<SupplierRecord>(d));
}

export async function getSupplier(id: string): Promise<SupplierRecord | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(SUPPLIERS).findOne({ _id: id });
  return doc ? fromDoc<SupplierRecord>(doc) : null;
}

async function nextSupplierNumber(): Promise<string> {
  const n = await nextSequenceValue(SUPPLIER_SEQ, 1);
  return `SUP-${String(n).padStart(4, "0")}`;
}

export interface CreateSupplierInput {
  projectId?: string;
  name: string;
  tier: SupplierTier;
  category: string;
  region: string;
  onTimeRate: number;
  singleSource?: boolean;
  financialRisk: FinancialRisk;
  notes?: string;
  approvedVendor?: boolean;
  leadTimeWeeks?: number;
  capacity?: SupplierCapacity;
  parentSupplierId?: string;
  suppliesToSupplierId?: string;
  component?: string;
  dependencyNote?: string;
}

export async function createSupplier(input: CreateSupplierInput): Promise<SupplierRecord> {
  await init();
  const db = await getDb();
  const id = await nextSupplierNumber();
  const projectId = input.projectId ?? SEED_PROJECT_ID;
  const record: SupplierRecord = {
    id,
    projectId,
    name: input.name,
    tier: input.tier,
    category: input.category,
    region: input.region,
    onTimeRate: input.onTimeRate,
    singleSource: input.singleSource ?? false,
    financialRisk: input.financialRisk,
    notes: input.notes,
    dateAdded: todayLabel(),
    approvedVendor: input.approvedVendor ?? false,
    leadTimeWeeks: input.leadTimeWeeks ?? 4,
    capacity: input.capacity ?? "Medium",
    parentSupplierId: input.parentSupplierId || undefined,
    suppliesToSupplierId: input.suppliesToSupplierId || undefined,
    component: input.component || undefined,
    dependencyNote: input.dependencyNote || undefined,
  };
  await db.collection<Doc>(SUPPLIERS).insertOne(toDoc({ ...record, createdAtMs: Date.now() } as never) as never);
  return record;
}

export type UpdateSupplierInput = Partial<
  Pick<
    SupplierRecord,
    | "name"
    | "tier"
    | "category"
    | "region"
    | "onTimeRate"
    | "singleSource"
    | "financialRisk"
    | "notes"
    | "approvedVendor"
    | "leadTimeWeeks"
    | "capacity"
    | "parentSupplierId"
    | "suppliesToSupplierId"
    | "component"
    | "dependencyNote"
  >
>;

export async function updateSupplier(id: string, patch: UpdateSupplierInput): Promise<SupplierRecord | null> {
  await init();
  const existing = await getSupplier(id);
  if (!existing) return null;
  const merged: SupplierRecord = { ...existing, ...patch };
  const db = await getDb();
  const { id: _id, projectId, createdAtMs, ...rest } = merged as SupplierRecord & { createdAtMs?: number };
  await db.collection<Doc>(SUPPLIERS).updateOne({ _id: id }, { $set: rest });
  return merged;
}

export async function deleteSupplier(id: string): Promise<boolean> {
  await init();
  const db = await getDb();
  const result = await db.collection<Doc>(SUPPLIERS).deleteOne({ _id: id });
  return result.deletedCount > 0;
}

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------

export async function listShipments(projectId?: string): Promise<ShipmentRecord[]> {
  await init();
  const db = await getDb();
  const filter = projectId ? { projectId } : {};
  const docs = await db.collection<Doc>(SHIPMENTS).find(filter).sort({ createdAtMs: -1 }).toArray();
  return docs.map((d) => fromDoc<ShipmentRecord>(d));
}

export async function getShipment(id: string): Promise<ShipmentRecord | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(SHIPMENTS).findOne({ _id: id });
  return doc ? fromDoc<ShipmentRecord>(doc) : null;
}

async function nextShipmentNumber(): Promise<string> {
  const n = await nextSequenceValue(SHIPMENT_SEQ, 1);
  return `SHP-${String(n).padStart(4, "0")}`;
}

export interface CreateShipmentInput {
  projectId?: string;
  itemName: string;
  category: string;
  supplierId?: string | null;
  supplierName: string;
  poNumber?: string;
  packageId?: string;
  equipmentId?: string;
  materialCode?: string;
  linkedDocId?: string;
  linkedActivityId?: string;
  status?: ShipmentStatus;
  originLocation: string;
  destinationLocation: string;
  orderDate?: string;
  quotedLeadTimeWeeks: number;
  requiredOnSiteDate?: string;
  estimatedArrival: string;
  carrier?: string;
  trackingRef?: string;
  lastUpdateNote?: string;
}

export async function createShipment(input: CreateShipmentInput): Promise<ShipmentRecord> {
  await init();
  const db = await getDb();
  const id = await nextShipmentNumber();
  const now = Date.now();
  const projectId = input.projectId ?? SEED_PROJECT_ID;
  const orderDateMs = input.orderDate ? new Date(input.orderDate).getTime() : now;
  const estimatedArrivalMs = new Date(input.estimatedArrival).getTime();

  const record: ShipmentRecord = {
    id,
    projectId,
    itemName: input.itemName,
    category: input.category,
    supplierId: input.supplierId ?? null,
    supplierName: input.supplierName,
    poNumber: input.poNumber,
    packageId: input.packageId,
    equipmentId: input.equipmentId,
    materialCode: input.materialCode,
    linkedDocId: input.linkedDocId,
    linkedActivityId: input.linkedActivityId,
    status: input.status ?? "Ordered",
    originLocation: input.originLocation,
    destinationLocation: input.destinationLocation,
    orderDate: input.orderDate ?? todayLabel(),
    orderDateMs: Number.isFinite(orderDateMs) ? orderDateMs : now,
    quotedLeadTimeWeeks: input.quotedLeadTimeWeeks,
    requiredOnSiteDate: input.requiredOnSiteDate,
    estimatedArrival: input.estimatedArrival,
    estimatedArrivalMs: Number.isFinite(estimatedArrivalMs) ? estimatedArrivalMs : now,
    actualArrival: undefined,
    carrier: input.carrier,
    trackingRef: input.trackingRef,
    lastUpdateNote: input.lastUpdateNote,
    dateAdded: todayLabel(),
  };

  await db.collection<Doc>(SHIPMENTS).insertOne(toDoc({ ...record, createdAtMs: now } as never) as never);
  return record;
}

export type UpdateShipmentInput = Partial<
  Pick<
    ShipmentRecord,
    | "itemName"
    | "category"
    | "status"
    | "originLocation"
    | "destinationLocation"
    | "quotedLeadTimeWeeks"
    | "requiredOnSiteDate"
    | "estimatedArrival"
    | "actualArrival"
    | "carrier"
    | "trackingRef"
    | "lastUpdateNote"
    | "poNumber"
    | "packageId"
    | "equipmentId"
    | "materialCode"
  >
>;

export async function updateShipment(id: string, patch: UpdateShipmentInput): Promise<ShipmentRecord | null> {
  await init();
  const existing = await getShipment(id);
  if (!existing) return null;
  const merged: ShipmentRecord = { ...existing, ...patch };
  const estimatedArrivalMs = new Date(merged.estimatedArrival).getTime();
  if (Number.isFinite(estimatedArrivalMs)) merged.estimatedArrivalMs = estimatedArrivalMs;

  const db = await getDb();
  const { id: _id, projectId, createdAtMs, ...rest } = merged as ShipmentRecord & { createdAtMs?: number };
  await db.collection<Doc>(SHIPMENTS).updateOne({ _id: id }, { $set: rest });
  return merged;
}

export async function deleteShipment(id: string): Promise<boolean> {
  await init();
  const db = await getDb();
  const result = await db.collection<Doc>(SHIPMENTS).deleteOne({ _id: id });
  return result.deletedCount > 0;
}
