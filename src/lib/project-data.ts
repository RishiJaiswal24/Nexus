// Root entity for the platform. Every other domain record (documents,
// compliance checks, schedules, shipments, commissioning tests, RFIs)
// carries a `projectId` that points back here — see
// `src/lib/server/project-store.ts` for persistence and
// `docs/redesign` for the full data-model rationale.

export type ContractType = "EPC" | "EPCM" | "Design-Build" | "Design-Bid-Build";
export type ProjectStatus = "Planning" | "Active" | "Commissioning" | "Closeout" | "Complete";

export interface Project {
  id: string;
  name: string;
  code: string;
  client: string;
  location: string;
  contractType: ContractType;
  status: ProjectStatus;
  startDateIso: string;
  targetCompletionIso?: string;
  disciplines: string[];
  areas: string[];
  createdAtMs: number;
}

/** The fixed id of the seed project — every legacy (pre-project) record in
 * the existing SQLite tables is migrated to point here so nothing orphans
 * when the projectId column is introduced. */
export const SEED_PROJECT_ID = "proj-seed-001";

export const defaultDisciplines = [
  "Civil",
  "Structural",
  "Mechanical",
  "Electrical",
  "Instrumentation & Controls",
  "Fire & Life Safety",
  "Process",
  "Telecom / ICT",
];

// --- Procurement package -----------------------------------------------

export interface Package {
  id: string;
  projectId: string;
  name: string;
  discipline: string;
  budgetCode?: string;
  vendorIds: string[];
  createdAtMs: number;
}

// --- Vendor (generalizes the supply-chain module's SupplierRecord so the
// same vendor identity is visible from Documents, Compliance, and RFI too) --

export interface VendorRef {
  id: string;
  projectId: string;
  name: string;
  packageIds: string[];
}

// --- Equipment / Subsystem hierarchy (feeds Commissioning + Documents) --

export interface EquipmentNode {
  id: string;
  projectId: string;
  parentId?: string; // self-referencing: subsystem -> equipment
  tag: string;
  name: string;
  kind: "Subsystem" | "Equipment";
  area?: string;
  packageId?: string;
  vendorId?: string;
}

export const projectModuleSlugs = [
  "overview",
  "documents",
  "compliance",
  "schedule",
  "supply-chain",
  "commissioning",
  "rfi",
  "knowledge",
  "copilot",
  "settings",
] as const;

export type ProjectModuleSlug = (typeof projectModuleSlugs)[number];
