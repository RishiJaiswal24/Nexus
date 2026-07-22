import { NextResponse } from "next/server";
import { listDeviations, seedIfEmpty as seedDeviationsIfEmpty } from "@/lib/server/compliance-store";
import { listRisks, seedIfEmpty as seedRisksIfEmpty } from "@/lib/server/schedule-store";
import { listShipments } from "@/lib/server/supply-chain-store";
import { listRfis, seedIfEmpty as seedRfisIfEmpty } from "@/lib/server/rfi-store";
import { listTests, seedIfEmpty as seedCommissioningIfEmpty } from "@/lib/server/commissioning-store";
import { seedDeviations } from "@/lib/compliance-data";
import { seedRiskLog } from "@/lib/schedule-data";
import { rfiLog as seedRfiLog } from "@/lib/rfi-data";

export const runtime = "nodejs";

/**
 * Real aggregate counts pulled from the actual persisted stores (module 1's
 * document count is added client-side from /api/documents, alongside the
 * other counts here). Replaces the static "0" placeholders that used to
 * live in modules.ts.
 */
export async function GET() {
  await seedDeviationsIfEmpty(seedDeviations);
  await seedRisksIfEmpty(seedRiskLog);
  await seedRfisIfEmpty(seedRfiLog);
  await seedCommissioningIfEmpty();

  const deviations = await listDeviations();
  const risks = await listRisks();
  const shipments = await listShipments();
  const rfis = await listRfis();
  const commissioningTests = await listTests();

  const openDeviations = deviations.filter((d) => d.status === "Open" || d.status === "Under Review");
  const criticalOpenDeviations = openDeviations.filter((d) => d.severity === "Critical");
  const openCriticalRisks = risks.filter(
    (r) => r.riskLevel === "Critical" && (r.status === "Open" || r.status === "Mitigating")
  );
  const delayedShipments = shipments.filter((s) => s.status === "Delayed");
  const criticalDelayedShipments = delayedShipments.filter(
    (s) => s.requiredOnSiteDate && s.estimatedArrivalMs > new Date(s.requiredOnSiteDate).getTime()
  );
  const openRfis = rfis.filter((r) => r.status === "Open" || r.status === "Overdue");
  const overdueRfis = rfis.filter((r) => r.status === "Overdue");
  const commissioningPassed = commissioningTests.filter((t) => t.status === "Pass");
  const commissioningOpenIssues = commissioningTests.filter((t) => t.status === "Fail" || t.status === "Retest");

  return NextResponse.json({
    compliance: {
      openDeviations: openDeviations.length,
      criticalOpenDeviations: criticalOpenDeviations.length,
    },
    scheduleRisk: {
      openCriticalRisks: openCriticalRisks.length,
    },
    supplyChain: {
      shipmentsTracked: shipments.length,
      delayed: delayedShipments.length,
      criticalDelayed: criticalDelayedShipments.length,
    },
    rfi: {
      open: openRfis.length,
      overdue: overdueRfis.length,
    },
    commissioning: {
      testsCompleted: commissioningPassed.length,
      totalTests: commissioningTests.length,
      openIssues: commissioningOpenIssues.length,
    },
  });
}
