import { eventBus } from "@/lib/server/event-bus";
import { createRisk, getActivity } from "@/lib/server/schedule-store";
import { setBlockedReasonForEquipment, setBlockedReasonForCategory } from "@/lib/server/commissioning-store";
import { commissioningCategories } from "@/lib/commissioning-data";

// Guarded with a globalThis flag (same reasoning as the event bus itself)
// so Next.js dev-mode hot reloads never register the same handler twice,
// which would double-fire every reaction.
declare global {
  // eslint-disable-next-line no-var
  var __nexusHandlersRegistered: boolean | undefined;
}

export function registerEventHandlers(): void {
  if (globalThis.__nexusHandlersRegistered) return;
  globalThis.__nexusHandlersRegistered = true;

  eventBus.onTyped("shipment.delayed", async (payload) => {
    const { shipmentId, projectId, itemName, equipmentId, linkedActivityId } = payload;

    // 1. Flag schedule risk on the activity this shipment feeds, if any.
    if (linkedActivityId) {
      const activity = await getActivity(linkedActivityId);
      if (activity) {
        await createRisk({
          projectId,
          activityId: activity.id,
          activityName: activity.name,
          discipline: activity.discipline,
          riskLevel: "High",
          riskScore: 75,
          riskFactors: [`Linked shipment "${itemName}" (${shipmentId}) delayed`, "Material delay"],
          startDate: "TBD — recalculate on next schedule run",
          finishDate: "TBD — recalculate on next schedule run",
          totalFloat: 0,
          flaggedBy: "Supply Chain (auto)",
          mitigationPlan: `Track ${shipmentId}; consider resequencing "${activity.name}" or expediting shipment.`,
        });
      }
    }

    // 2. Block dependent commissioning tests on the equipment this
    // shipment delivers into — a commissioning engineer opening that
    // equipment's tests sees why up front instead of finding out at
    // test time that the part never arrived.
    if (equipmentId) {
      await setBlockedReasonForEquipment(
        projectId,
        equipmentId,
        `Blocked: shipment "${itemName}" (${shipmentId}) is delayed`
      );
    }
  });

  eventBus.onTyped("shipment.resolved", async (payload) => {
    const { projectId, equipmentId } = payload;
    if (equipmentId) {
      await setBlockedReasonForEquipment(projectId, equipmentId, null);
    }
  });

  eventBus.onTyped("compliance.ncrRaised", async (payload) => {
    const { deviationId, projectId, discipline } = payload;
    // NCRs aren't tagged to specific equipment (they're document-vs-document
    // comparisons, not asset-level records), so this matches on discipline
    // against the commissioning category list rather than one equipment id.
    const matchingCategories = commissioningCategories.filter((c) =>
      c.toLowerCase().includes(discipline.toLowerCase())
    );
    for (const category of matchingCategories) {
      await setBlockedReasonForCategory(projectId, category, `Blocked: open NCR ${deviationId}`);
    }
  });

  eventBus.onTyped("document.uploaded", () => {
    // Indexing into the Knowledge Base already happens synchronously as
    // part of the ingestion pipeline (see lib/ingestion/pipeline.ts) — this
    // event exists so future consumers (e.g. "suggest as compliance
    // reference" prompts) have somewhere to hook in without editing the
    // upload flow itself.
  });
}
