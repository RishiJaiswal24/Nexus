import { NextResponse } from "next/server";
import { listDeviations, seedIfEmpty as seedDeviationsIfEmpty } from "@/lib/server/compliance-store";
import { listRisks, seedIfEmpty as seedRisksIfEmpty } from "@/lib/server/schedule-store";
import { listShipments } from "@/lib/server/supply-chain-store";
import { seedDeviations } from "@/lib/compliance-data";
import { seedRiskLog } from "@/lib/schedule-data";

export const runtime = "nodejs";

export interface NotificationItem {
  id: string;
  kind: "Deviation" | "Schedule Risk" | "Shipment";
  title: string;
  detail: string;
  href: string;
}

export async function GET() {
  await seedDeviationsIfEmpty(seedDeviations);
  await seedRisksIfEmpty(seedRiskLog);

  const notifications: NotificationItem[] = [];

  for (const d of await listDeviations()) {
    if (d.severity === "Critical" && (d.status === "Open" || d.status === "Under Review")) {
      notifications.push({
        id: d.id,
        kind: "Deviation",
        title: `${d.id} — ${d.title}`,
        detail: `${d.discipline} \u00b7 Critical \u00b7 ${d.status}`,
        href: "/modules/compliance",
      });
    }
  }

  for (const r of await listRisks()) {
    if (r.riskLevel === "Critical" && (r.status === "Open" || r.status === "Mitigating")) {
      notifications.push({
        id: r.id,
        kind: "Schedule Risk",
        title: r.activityName,
        detail: `${r.discipline} \u00b7 Critical \u00b7 total float ${r.totalFloat}d`,
        href: "/modules/schedule-risk",
      });
    }
  }

  for (const s of await listShipments()) {
    const isLateDelayed =
      s.status === "Delayed" ||
      (s.requiredOnSiteDate && s.estimatedArrivalMs > new Date(s.requiredOnSiteDate).getTime());
    if (isLateDelayed) {
      notifications.push({
        id: s.id,
        kind: "Shipment",
        title: s.itemName,
        detail: `${s.supplierName} \u00b7 ${s.status} \u00b7 ETA ${s.estimatedArrival}`,
        href: "/modules/supply-chain",
      });
    }
  }

  return NextResponse.json({ notifications });
}
