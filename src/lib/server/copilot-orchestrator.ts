import { listDeviations } from "@/lib/server/compliance-store";
import { listRisks } from "@/lib/server/schedule-store";
import { listShipments, listSuppliers } from "@/lib/server/supply-chain-store";
import { listTests } from "@/lib/server/commissioning-store";
import { listRfis } from "@/lib/server/rfi-store";
import type { CopilotSource } from "@/lib/server/gemini";

interface DomainRouter {
  domain: CopilotSource["domain"];
  keywords: RegExp;
}

// Coarse keyword routing decides which modules are worth pulling records
// from for a given question — this is what lets "what procurement
// packages are delayed" only touch Supply Chain instead of dumping every
// module's data into every prompt. A question matching nothing specific
// (or matching several domains, e.g. "which shipment affects the critical
// path") pulls from every domain it matches, which can be more than one.
const routers: DomainRouter[] = [
  { domain: "Compliance", keywords: /complian|ncr|deviat|non.?conform|spec(ification)?/i },
  { domain: "Schedule", keywords: /schedul|critical path|float|delay|activit|milestone/i },
  { domain: "Supply Chain", keywords: /shipment|supplier|vendor|procure|deliver|package|material/i },
  { domain: "Commissioning", keywords: /commission|test|punch|ist\b|acceptance/i },
  { domain: "RFI", keywords: /rfi|request for information|clarifi/i },
];

function matchedDomains(query: string): CopilotSource["domain"][] {
  const hits = routers.filter((r) => r.keywords.test(query)).map((r) => r.domain);
  // Nothing matched a specific domain — pull a light summary from every
  // domain rather than guessing wrong and answering from nothing.
  return hits.length > 0 ? hits : routers.map((r) => r.domain);
}

/** Gathers up to ~15 grounding records from whichever modules the question
 * touches, scoped to one project. Each record becomes one numbered
 * [n] source the LLM can cite — see gemini.ts generateCopilotAnswer. */
export async function gatherCopilotContext(projectId: string, query: string): Promise<CopilotSource[]> {
  const domains = new Set(matchedDomains(query));
  const sources: CopilotSource[] = [];
  const PER_DOMAIN_CAP = 6;

  if (domains.has("Compliance")) {
    const deviations = (await listDeviations(projectId)).filter((d) => d.status === "Open" || d.status === "Under Review");
    for (const d of deviations.slice(0, PER_DOMAIN_CAP)) {
      sources.push({
        index: 0,
        domain: "Compliance",
        title: `${d.id} — ${d.title}`,
        detail: `Status: ${d.status}. Severity: ${d.severity}. Discipline: ${d.discipline}. Requirement: ${d.requirementText}`,
        href: `/projects/${projectId}/compliance`,
      });
    }
  }

  if (domains.has("Schedule")) {
    const risks = (await listRisks(projectId)).filter((r) => r.status === "Open");
    for (const r of risks.slice(0, PER_DOMAIN_CAP)) {
      sources.push({
        index: 0,
        domain: "Schedule",
        title: `${r.id} — ${r.activityName}`,
        detail: `Risk level: ${r.riskLevel} (score ${r.riskScore}). Discipline: ${r.discipline}. Factors: ${r.riskFactors.join(", ")}. ${
          r.mitigationPlan ? `Mitigation: ${r.mitigationPlan}` : ""
        }`,
        href: `/projects/${projectId}/schedule-risk`,
      });
    }
  }

  if (domains.has("Supply Chain")) {
    const shipments = await listShipments(projectId);
    const priority = [...shipments].sort((a, b) => {
      const flagged = (s: typeof a) => (s.status === "Delayed" || s.status === "Customs Hold" ? 0 : 1);
      return flagged(a) - flagged(b);
    });
    for (const s of priority.slice(0, PER_DOMAIN_CAP)) {
      sources.push({
        index: 0,
        domain: "Supply Chain",
        title: `${s.id} — ${s.itemName}`,
        detail: `Status: ${s.status}. Supplier: ${s.supplierName}. PO: ${s.poNumber ?? "n/a"}. Material code: ${
          s.materialCode ?? "n/a"
        }. Estimated arrival: ${s.estimatedArrival}. ${
          s.linkedActivityId ? `Linked schedule activity: ${s.linkedActivityId}.` : ""
        } ${s.equipmentId ? `Linked equipment: ${s.equipmentId}.` : ""}`,
        href: `/projects/${projectId}/supply-chain`,
      });
    }
    const suppliers = (await listSuppliers(projectId)).filter((s) => s.financialRisk !== "Low" || s.singleSource);
    for (const s of suppliers.slice(0, 3)) {
      sources.push({
        index: 0,
        domain: "Supply Chain",
        title: `Supplier — ${s.name}`,
        detail: `Tier: ${s.tier}. On-time rate: ${s.onTimeRate}%. Financial risk: ${s.financialRisk}. ${
          s.singleSource ? "Single-source dependency." : ""
        }`,
        href: `/projects/${projectId}/supply-chain`,
      });
    }
  }

  if (domains.has("Commissioning")) {
    const tests = await listTests(projectId);
    const notable = tests.filter((t) => t.status === "Fail" || t.blockedReason);
    for (const t of notable.slice(0, PER_DOMAIN_CAP)) {
      sources.push({
        index: 0,
        domain: "Commissioning",
        title: `${t.id} — ${t.title}`,
        detail: `Status: ${t.status}. Category: ${t.category}. ${t.blockedReason ? `Blocked: ${t.blockedReason}` : ""}`,
        href: `/projects/${projectId}/commissioning`,
      });
    }
  }

  if (domains.has("RFI")) {
    const rfis = (await listRfis(projectId)).filter((r) => r.status === "Open" || r.status === "Overdue");
    for (const r of rfis.slice(0, PER_DOMAIN_CAP)) {
      sources.push({
        index: 0,
        domain: "RFI",
        title: `${r.id} — ${r.title}`,
        detail: `Status: ${r.status}. Discipline: ${r.discipline}. Days open: ${r.daysOpen}. Cost impact: ${r.costImpact}. Schedule impact: ${r.scheduleImpact}.`,
        href: `/projects/${projectId}/rfi-intelligence`,
      });
    }
  }

  // Number sources in final gathered order.
  return sources.slice(0, 18).map((s, i) => ({ ...s, index: i + 1 }));
}
