export type ShipmentStatus =
  | "Ordered"
  | "In Fabrication"
  | "In Transit"
  | "Customs Hold"
  | "Delivered"
  | "Delayed";

export type SupplierTier = "Tier 1" | "Tier 2" | "Tier 3";
export type FinancialRisk = "Low" | "Medium" | "High";
export type RiskLevel = "Low" | "Medium" | "High" | "Critical";
export type SupplierCapacity = "Low" | "Medium" | "High";

/** A supplier/vendor entered into the real supplier risk registry. */
export interface SupplierRecord {
  id: string;
  projectId?: string;
  name: string;
  tier: SupplierTier;
  category: string;
  region: string;
  /** Historical on-time delivery rate, 0-100. */
  onTimeRate: number;
  /** No qualified alternate is currently on file for this scope of supply. */
  singleSource: boolean;
  financialRisk: FinancialRisk;
  notes?: string;
  dateAdded: string;

  // --- Alternative-sourcing fields (used to actually filter/rank alternates) ---
  /** Whether this vendor has cleared procurement's approval process for this scope. */
  approvedVendor: boolean;
  /** Quoted lead time in weeks for this supplier's typical scope of supply. */
  leadTimeWeeks: number;
  /** Rough available capacity to take on additional/expedited orders. */
  capacity: SupplierCapacity;

  // --- Multi-tier supplier chain fields ---
  /** The Tier-1 (or upstream) supplier this vendor supplies through, if any. */
  parentSupplierId?: string;
  /** A downstream supplier this vendor supplies into, if any (sub-vendor / fabricator relationship). */
  suppliesToSupplierId?: string;
  /** The specific component or sub-assembly this supplier is responsible for in the chain. */
  component?: string;
  /** Free-text note on the nature of the dependency (e.g. "sole fabricator of control panels"). */
  dependencyNote?: string;
}

/** A tracked shipment / critical piece of equipment moving through procurement and delivery. */
export interface ShipmentRecord {
  id: string;
  projectId?: string;
  itemName: string;
  category: string;
  supplierId: string | null;
  /** Denormalized supplier name so the shipment still reads sensibly if the supplier record is later removed. */
  supplierName: string;
  poNumber?: string;
  /** Procurement package this shipment belongs to (e.g. "Electrical – LV Switchgear"). */
  packageId?: string;
  /** Equipment/subsystem this shipment delivers into — see project-data.ts EquipmentNode. */
  equipmentId?: string;
  materialCode?: string;
  linkedDocId?: string;
  linkedActivityId?: string;
  status: ShipmentStatus;
  originLocation: string;
  destinationLocation: string;
  orderDate: string;
  orderDateMs: number;
  quotedLeadTimeWeeks: number;
  requiredOnSiteDate?: string;
  estimatedArrival: string;
  estimatedArrivalMs: number;
  actualArrival?: string;
  carrier?: string;
  trackingRef?: string;
  lastUpdateNote?: string;
  dateAdded: string;
}

export const shipmentStatusOrder: ShipmentStatus[] = [
  "Ordered",
  "In Fabrication",
  "In Transit",
  "Customs Hold",
  "Delivered",
  "Delayed",
];

/**
 * Fraction of the way through the ordered -> delivered lifecycle each status represents.
 * This is a status-derived stage indicator, NOT geospatial/GPS tracking — there are no
 * coordinates behind it, so the UI must label it "lifecycle stage", never "route" or "location".
 */
export const shipmentStatusProgress: Record<ShipmentStatus, number> = {
  Ordered: 0.05,
  "In Fabrication": 0.3,
  "In Transit": 0.65,
  "Customs Hold": 0.8,
  Delayed: 0.55,
  Delivered: 1,
};

export const supplierTiers: SupplierTier[] = ["Tier 1", "Tier 2", "Tier 3"];
export const financialRiskLevels: FinancialRisk[] = ["Low", "Medium", "High"];
