import {
  ShipmentRecord,
  SupplierRecord,
  RiskLevel,
  ShipmentStatus,
} from "@/lib/supply-chain-data";
import { CpmActivity } from "@/lib/schedule-engine";

function riskLevelFor(score: number): RiskLevel {
  if (score >= 65) return "Critical";
  if (score >= 40) return "High";
  if (score >= 18) return "Medium";
  return "Low";
}

function daysBetween(fromMs: number, toMs: number): number {
  return Math.round((toMs - fromMs) / (1000 * 60 * 60 * 24));
}

// ---------------------------------------------------------------------------
// Supplier risk scoring — historical reliability, sourcing depth, financial health.
// ---------------------------------------------------------------------------

export interface SupplierRiskAssessment {
  supplier: SupplierRecord;
  riskScore: number;
  riskLevel: RiskLevel;
  riskFactors: string[];
}

export function assessSupplierRisk(supplier: SupplierRecord): SupplierRiskAssessment {
  const factors: string[] = [];
  let score = 0;

  if (supplier.onTimeRate < 70) {
    score += 30;
    factors.push(`Historical on-time delivery rate is only ${supplier.onTimeRate}% — well below a reliable threshold.`);
  } else if (supplier.onTimeRate < 85) {
    score += 15;
    factors.push(`On-time delivery rate of ${supplier.onTimeRate}% is below the 85% target.`);
  }

  if (supplier.singleSource) {
    score += 25;
    factors.push("No qualified alternate supplier on file for this scope — single point of failure.");
  }

  if (supplier.financialRisk === "High") {
    score += 25;
    factors.push("Financial risk flagged High — elevated risk of insolvency-driven delay.");
  } else if (supplier.financialRisk === "Medium") {
    score += 10;
    factors.push("Financial risk flagged Medium — monitor for payment or capacity issues.");
  }

  if (supplier.tier === "Tier 1") {
    score += 5;
    factors.push("Tier 1 (direct) supplier — a delay here has no intermediate buffer.");
  }

  if (!supplier.approvedVendor) {
    score += 15;
    factors.push("Not on the approved-vendor list for this scope — procurement sign-off is outstanding.");
  }

  if (supplier.capacity === "Low") {
    score += 10;
    factors.push("Available capacity flagged Low — limited ability to absorb an expedite request.");
  }

  if (factors.length === 0) factors.push("No elevated risk factors on file for this supplier.");

  score = Math.min(100, score);
  return { supplier, riskScore: score, riskLevel: riskLevelFor(score), riskFactors: factors };
}

// ---------------------------------------------------------------------------
// Shipment / equipment ETA risk — lead-time overrun, schedule feed, supplier risk.
// ---------------------------------------------------------------------------

export interface ShipmentRiskAssessment {
  shipment: ShipmentRecord;
  riskScore: number;
  riskLevel: RiskLevel;
  riskFactors: string[];
  daysUntilArrival: number;
  bufferDays: number | null; // estimatedArrival vs requiredOnSiteDate; negative = arrives after it's needed
  /** The ISO date actually used to compute bufferDays — may come from a linked schedule activity rather than the shipment's own field (Module 4 fix #12). Null if no date was available at all. */
  requiredOnSiteDateUsed: string | null;
  /** Where requiredOnSiteDateUsed came from, so the UI can label it correctly instead of showing a blank field next to a live calculation. */
  requiredOnSiteDateSource: "manual" | "linked-activity" | null;
  feedsCriticalPath: boolean;
}

export function assessShipmentRisk(
  shipment: ShipmentRecord,
  supplier: SupplierRecord | null,
  linkedActivity: CpmActivity | null
): ShipmentRiskAssessment {
  const factors: string[] = [];
  let score = 0;
  const now = Date.now();

  if (shipment.status === "Delivered") {
    return {
      shipment,
      riskScore: 0,
      riskLevel: "Low",
      riskFactors: ["Delivered."],
      daysUntilArrival: 0,
      bufferDays: null,
      requiredOnSiteDateUsed: null,
      requiredOnSiteDateSource: null,
      feedsCriticalPath: false,
    };
  }

  const daysUntilArrival = daysBetween(now, shipment.estimatedArrivalMs);

  if (shipment.status === "Delayed") {
    score += 35;
    factors.push("Shipment is already flagged Delayed by the carrier or supplier.");
  }

  // Elapsed vs. quoted lead time — is this shipment already running long?
  const elapsedWeeks = daysBetween(shipment.orderDateMs, now) / 7;
  if (elapsedWeeks > shipment.quotedLeadTimeWeeks) {
    const overWeeks = Math.ceil(elapsedWeeks - shipment.quotedLeadTimeWeeks);
    score += Math.min(25, 8 + overWeeks * 3);
    factors.push(
      `Already ${overWeeks} week${overWeeks === 1 ? "" : "s"} past the quoted ${shipment.quotedLeadTimeWeeks}-week lead time and not yet delivered.`
    );
  }

  // Required-on-site buffer, from a linked schedule activity or manual date.
  // Module 4 fix #12: the manually-entered requiredOnSiteDate takes priority
  // when present — a linked activity's start date is only a fallback for
  // shipments that haven't had a required date entered yet. Either way, we
  // record which date and source actually drove the calc so the UI can show
  // it (previously the UI only ever displayed shipment.requiredOnSiteDate,
  // so a shipment relying on a linked activity showed "—" next to a live
  // "Nd late" figure with no visible date behind it).
  let bufferDays: number | null = null;
  const requiredIso = shipment.requiredOnSiteDate || linkedActivity?.startDateIso;
  const requiredSource: "manual" | "linked-activity" | null = shipment.requiredOnSiteDate
    ? "manual"
    : linkedActivity?.startDateIso
    ? "linked-activity"
    : null;
  let requiredOnSiteDateUsed: string | null = null;
  if (requiredIso) {
    const requiredMs = new Date(requiredIso).getTime();
    if (Number.isFinite(requiredMs)) {
      requiredOnSiteDateUsed = requiredIso;
      bufferDays = daysBetween(shipment.estimatedArrivalMs, requiredMs);
      if (bufferDays < 0) {
        score += Math.min(30, 15 + Math.ceil(-bufferDays / 7) * 3);
        factors.push(
          `Estimated arrival is ${-bufferDays} day${-bufferDays === 1 ? "" : "s"} after the date it's needed on site.`
        );
      } else if (bufferDays < 7) {
        score += 10;
        factors.push(`Only ${bufferDays} day${bufferDays === 1 ? "" : "s"} of buffer before it's needed on site.`);
      }
    }
  }

  const feedsCriticalPath = Boolean(linkedActivity?.isCritical);
  if (feedsCriticalPath) {
    score += 20;
    factors.push(
      `Feeds a critical-path schedule activity (${linkedActivity!.id} — ${linkedActivity!.name}) — any delay here pushes project finish.`
    );
  }

  if (supplier) {
    const supplierRisk = assessSupplierRisk(supplier);
    if (supplierRisk.riskLevel === "Critical" || supplierRisk.riskLevel === "High") {
      score += 15;
      factors.push(`Supplier risk is ${supplierRisk.riskLevel} (${supplierRisk.riskScore}/100) — ${supplier.name}.`);
    }
  }

  if (daysUntilArrival < 0) {
    score += 10;
    factors.push(`Estimated arrival date has passed (${-daysUntilArrival} day${-daysUntilArrival === 1 ? "" : "s"} ago) with no delivery recorded.`);
  }

  if (factors.length === 0) factors.push("No elevated risk factors detected.");

  score = Math.min(100, score);
  return {
    shipment,
    riskScore: score,
    riskLevel: riskLevelFor(score),
    riskFactors: factors,
    daysUntilArrival,
    bufferDays,
    requiredOnSiteDateUsed,
    requiredOnSiteDateSource: requiredOnSiteDateUsed ? requiredSource : null,
    feedsCriticalPath,
  };
}

// ---------------------------------------------------------------------------
// Dashboard summary
// ---------------------------------------------------------------------------

export interface SupplyChainSummary {
  totalShipments: number;
  inTransit: number;
  delayed: number;
  delivered: number;
  criticalAlerts: number;
  highRiskCount: number;
  averageSupplierOnTime: number | null;
}

export function summarizeSupplyChain(
  shipmentRisks: ShipmentRiskAssessment[],
  suppliers: SupplierRecord[]
): SupplyChainSummary {
  const statusCount = (s: ShipmentStatus) =>
    shipmentRisks.filter((r) => r.shipment.status === s).length;

  return {
    totalShipments: shipmentRisks.length,
    inTransit: statusCount("In Transit") + statusCount("Customs Hold"),
    delayed: statusCount("Delayed"),
    delivered: statusCount("Delivered"),
    criticalAlerts: shipmentRisks.filter((r) => r.riskLevel === "Critical").length,
    highRiskCount: shipmentRisks.filter((r) => r.riskLevel === "High").length,
    averageSupplierOnTime: suppliers.length
      ? Math.round(suppliers.reduce((s, sup) => s + sup.onTimeRate, 0) / suppliers.length)
      : null,
  };
}

// ---------------------------------------------------------------------------
// Alternative-supplier ranking — Module 4 fix #27.
//
// Actually finds alternative suppliers from the registry instead of asking
// the model to invent a generic recommendation:
//   current supplier at risk -> filter compatible suppliers -> rank -> top 3
// ---------------------------------------------------------------------------

export interface AlternativeSupplierCandidate {
  supplier: SupplierRecord;
  matchScore: number; // higher is better
  matchReasons: string[];
}

/**
 * Filters the supplier registry down to vendors that could realistically take
 * over a given scope (same category, not the current/at-risk supplier itself),
 * then ranks the remainder by a blend of on-time performance, quoted lead
 * time, available capacity, financial risk, and approved-vendor status.
 * Returns the top candidates (default 3) for the AI step to explain.
 */
export function rankAlternativeSuppliers(
  category: string,
  currentSupplierId: string | null,
  suppliers: SupplierRecord[],
  options: { region?: string; limit?: number } = {}
): AlternativeSupplierCandidate[] {
  const limit = options.limit ?? 3;

  const compatible = suppliers.filter((s) => {
    if (s.id === currentSupplierId) return false;
    if (s.category.trim().toLowerCase() !== category.trim().toLowerCase()) return false;
    return true;
  });

  const scored = compatible.map((s) => {
    const reasons: string[] = [];
    let score = 0;

    if (s.approvedVendor) {
      score += 30;
      reasons.push("Already on the approved-vendor list — no qualification lead time.");
    } else {
      reasons.push("Not yet approved for this scope — would need procurement sign-off first.");
    }

    // On-time rate: 0-100 scaled to 0-30
    score += (s.onTimeRate / 100) * 30;
    if (s.onTimeRate >= 90) reasons.push(`Strong on-time history (${s.onTimeRate}%).`);
    else if (s.onTimeRate < 75) reasons.push(`On-time history is only ${s.onTimeRate}%.`);

    // Lead time: shorter is better, cap contribution at 20 points for <=2wk, tapering to 0 by 12wk+
    const leadScore = Math.max(0, 20 - Math.max(0, s.leadTimeWeeks - 2) * 2);
    score += leadScore;
    reasons.push(`Quoted lead time of ${s.leadTimeWeeks} week${s.leadTimeWeeks === 1 ? "" : "s"}.`);

    // Capacity
    if (s.capacity === "High") {
      score += 15;
      reasons.push("High available capacity to absorb an expedited order.");
    } else if (s.capacity === "Medium") {
      score += 7;
    } else {
      reasons.push("Low available capacity — may not be able to expedite.");
    }

    // Financial risk
    if (s.financialRisk === "Low") score += 5;
    else if (s.financialRisk === "High") {
      score -= 10;
      reasons.push("Financial risk flagged High.");
    }

    // Region match is a soft bonus, not a hard filter (an ocean-freight
    // alternate can still be viable), so it doesn't exclude candidates above.
    if (options.region && s.region.trim().toLowerCase() === options.region.trim().toLowerCase()) {
      score += 8;
      reasons.push(`Same region (${s.region}) — likely comparable freight lane.`);
    }

    return { supplier: s, matchScore: Math.round(score), matchReasons: reasons };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);
  return scored.slice(0, limit);
}

function deterministicAlternativeSupplierPlan(
  risk: ShipmentRiskAssessment,
  supplier: SupplierRecord | null,
  candidates: AlternativeSupplierCandidate[] = []
): string {
  const s = risk.shipment;
  const candidateLines =
    candidates.length > 0
      ? [
          "",
          "Top alternates found in the supplier registry:",
          ...candidates.map(
            (c, i) =>
              `${i + 1}. ${c.supplier.name} (${c.supplier.region}) \u2014 match score ${c.matchScore}. ${c.matchReasons[0] ?? ""}`
          ),
        ]
      : [
          "",
          "No compatible alternate suppliers are on file for this category yet — add one to the supplier registry to get a ranked recommendation instead of a generic note.",
        ];

  return [
    `Alternative-supplier note \u2014 ${s.id}: ${s.itemName}`,
    "",
    `Risk level: ${risk.riskLevel} (score ${risk.riskScore}/100)`,
    ...risk.riskFactors.map((f) => `\u2022 ${f}`),
    ...candidateLines,
    "",
    supplier?.singleSource
      ? "No qualified alternate is currently on file. Recommend procurement immediately begin qualifying a second source for this scope and requesting expedited quotes from at least two alternates before committing further schedule float to this vendor."
      : "Recommend requesting an expedited quote and confirmed ship date from an alternate supplier in parallel with continuing to press the current vendor, and re-evaluate once both dates are in hand.",
  ].join("\n");
}

export { deterministicAlternativeSupplierPlan };

// ---------------------------------------------------------------------------
// Multi-tier supplier dependency graph — Module 4 fix #26.
// ---------------------------------------------------------------------------

export interface SupplierDependencyNode {
  supplier: SupplierRecord;
  children: SupplierDependencyNode[];
  /** True if this node's parentSupplierId points at a supplier not in the registry, or forms a cycle. */
  isRoot: boolean;
}

/**
 * Builds a forest of supplier dependency trees from parentSupplierId links.
 * A supplier is a root if it has no parent on file, or its declared parent
 * doesn't exist in the registry. Guards against cycles so a bad data entry
 * can't hang the UI.
 */
export function buildSupplierDependencyForest(suppliers: SupplierRecord[]): SupplierDependencyNode[] {
  const byId = new Map(suppliers.map((s) => [s.id, s]));
  const childrenByParent = new Map<string, SupplierRecord[]>();

  for (const s of suppliers) {
    if (s.parentSupplierId && byId.has(s.parentSupplierId)) {
      const list = childrenByParent.get(s.parentSupplierId) ?? [];
      list.push(s);
      childrenByParent.set(s.parentSupplierId, list);
    }
  }

  function buildNode(s: SupplierRecord, visited: Set<string>, isRoot: boolean): SupplierDependencyNode {
    const nextVisited = new Set(visited).add(s.id);
    const children = (childrenByParent.get(s.id) ?? [])
      .filter((c) => !visited.has(c.id)) // cycle guard
      .map((c) => buildNode(c, nextVisited, false));
    return { supplier: s, children, isRoot };
  }

  const roots = suppliers.filter((s) => !s.parentSupplierId || !byId.has(s.parentSupplierId));
  return roots.map((s) => buildNode(s, new Set(), true));
}
