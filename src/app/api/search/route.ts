import { NextRequest, NextResponse } from "next/server";
import { listDeviations, seedIfEmpty as seedDeviationsIfEmpty } from "@/lib/server/compliance-store";
import { listRisks, listActivities, seedIfEmpty as seedRisksIfEmpty } from "@/lib/server/schedule-store";
import { listShipments } from "@/lib/server/supply-chain-store";
import { listRfis, seedIfEmpty as seedRfisIfEmpty } from "@/lib/server/rfi-store";
import { seedDeviations } from "@/lib/compliance-data";
import { seedRiskLog } from "@/lib/schedule-data";
import { rfiLog as seedRfiLog } from "@/lib/rfi-data";

export const runtime = "nodejs";

export interface SearchResult {
  id: string;
  type: "NCR" | "RFI" | "Schedule Risk" | "Schedule Activity" | "Shipment";
  title: string;
  snippet: string;
  href: string;
}

function matches(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle);
}

/**
 * Universal search across every server-persisted record type. Document /
 * chunk search (module 1's knowledge base, also MongoDB-backed now) is
 * handled client-side in the topbar instead of here — results from both
 * are merged there.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
  if (q.length < 2) return NextResponse.json({ results: [] });

  await seedDeviationsIfEmpty(seedDeviations);
  await seedRisksIfEmpty(seedRiskLog);
  await seedRfisIfEmpty(seedRfiLog);

  const results: SearchResult[] = [];

  for (const d of await listDeviations()) {
    if (matches(`${d.id} ${d.title} ${d.discipline} ${d.requirementText} ${d.specTitle} ${d.targetTitle}`, q)) {
      results.push({
        id: d.id,
        type: "NCR",
        title: `${d.id} — ${d.title}`,
        snippet: d.requirementText,
        href: "/modules/compliance",
      });
    }
  }

  for (const r of await listRisks()) {
    if (matches(`${r.id} ${r.activityName} ${r.discipline} ${r.riskFactors.join(" ")}`, q)) {
      results.push({
        id: r.id,
        type: "Schedule Risk",
        title: `${r.activityName} (${r.riskLevel})`,
        snippet: r.riskFactors.join(", "),
        href: "/modules/schedule-risk",
      });
    }
  }

  for (const a of await listActivities()) {
    if (matches(`${a.name} ${a.discipline} ${a.category} ${a.trade}`, q)) {
      results.push({
        id: a.id,
        type: "Schedule Activity",
        title: a.name,
        snippet: `${a.discipline} \u00b7 ${a.category} \u00b7 ${a.percentComplete}% complete`,
        href: "/modules/schedule-risk",
      });
    }
  }

  for (const s of await listShipments()) {
    if (matches(`${s.itemName} ${s.category} ${s.supplierName} ${s.poNumber ?? ""} ${s.status}`, q)) {
      results.push({
        id: s.id,
        type: "Shipment",
        title: s.itemName,
        snippet: `${s.supplierName} \u00b7 ${s.status} \u00b7 ETA ${s.estimatedArrival}`,
        href: "/modules/supply-chain",
      });
    }
  }

  for (const r of await listRfis()) {
    if (matches(`${r.id} ${r.title} ${r.discipline} ${r.resolution ?? ""}`, q)) {
      results.push({
        id: r.id,
        type: "RFI",
        title: `${r.id} — ${r.title}`,
        snippet: r.resolution ?? `${r.status} \u00b7 ${r.discipline} \u00b7 open ${r.daysOpen}d`,
        href: "/modules/rfi-intelligence",
      });
    }
  }

  return NextResponse.json({ results: results.slice(0, 30) });
}
