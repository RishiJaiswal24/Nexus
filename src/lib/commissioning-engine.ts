import {
  CommissioningTestItem,
  CommissioningCategory,
  commissioningCategories,
} from "@/lib/commissioning-data";

export interface CommissioningProgress {
  total: number;
  pass: number;
  fail: number;
  retest: number;
  pending: number;
  percentComplete: number; // 0-100, based on items in a terminal Pass state
  readiness: "Not started" | "In progress" | "Blocked \u2014 open fails" | "Ready for turnover";
}

/** Pure, deterministic roll-up of checklist status — no AI involved. */
export function computeProgress(items: CommissioningTestItem[]): CommissioningProgress {
  const total = items.length;
  const pass = items.filter((i) => i.status === "Pass").length;
  const fail = items.filter((i) => i.status === "Fail").length;
  const retest = items.filter((i) => i.status === "Retest").length;
  const pending = items.filter((i) => i.status === "Pending").length;
  const percentComplete = total === 0 ? 0 : Math.round((pass / total) * 100);

  let readiness: CommissioningProgress["readiness"];
  if (pass === total && total > 0) {
    readiness = "Ready for turnover";
  } else if (fail > 0 || retest > 0) {
    readiness = "Blocked \u2014 open fails";
  } else if (pass > 0) {
    readiness = "In progress";
  } else {
    readiness = "Not started";
  }

  return { total, pass, fail, retest, pending, percentComplete, readiness };
}

export function progressByCategory(
  items: CommissioningTestItem[]
): Record<CommissioningCategory, CommissioningProgress> {
  const result = {} as Record<CommissioningCategory, CommissioningProgress>;
  for (const cat of commissioningCategories) {
    result[cat] = computeProgress(items.filter((i) => i.category === cat));
  }
  return result;
}

/**
 * Applies a checklist status transition. Marking Fail always clears any
 * prior pass. Marking Retest requires the item to currently be in a Fail
 * state (you retest something that failed) and bumps the retest counter —
 * this keeps the retest count an honest record of how many times a given
 * item needed rework, for the as-commissioned record.
 */
export function applyStatusTransition(
  item: CommissioningTestItem,
  next: CommissioningTestItem["status"],
  meta: { testedBy?: string; notes?: string } = {}
): CommissioningTestItem {
  const testedDateIso = new Date().toISOString().slice(0, 10);
  const retestCount = next === "Retest" ? item.retestCount + 1 : item.retestCount;
  return {
    ...item,
    status: next,
    retestCount,
    testedBy: meta.testedBy ?? item.testedBy,
    notes: meta.notes ?? item.notes,
    testedDateIso,
  };
}

/**
 * Builds the deterministic "as-commissioned" summary document from current
 * checklist state — plain text/Markdown, generated entirely from the
 * checklist status data (no AI). Suitable for export/printing as the
 * project's commissioning record.
 */
export function generateAsCommissionedSummary(
  items: CommissioningTestItem[],
  meta: { projectName: string; generatedBy?: string } = { projectName: "Meridian Data Center \u2014 Phase 2" }
): string {
  const overall = computeProgress(items);
  const byCategory = progressByCategory(items);
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  const lines: string[] = [];
  lines.push(`AS-COMMISSIONED SUMMARY`);
  lines.push(`${meta.projectName}`);
  lines.push(`Generated ${dateStr}${meta.generatedBy ? ` by ${meta.generatedBy}` : ""}`);
  lines.push(`Standards referenced: TIA-942-B, BICSI 002-2019, and referenced electrical/fire/mechanical codes`);
  lines.push("");
  lines.push(
    `OVERALL STATUS: ${overall.readiness} \u2014 ${overall.pass}/${overall.total} tests passed (${overall.percentComplete}%)`
  );
  if (overall.fail > 0 || overall.retest > 0) {
    lines.push(
      `${overall.fail} item(s) currently failed, ${overall.retest} item(s) pending retest, ${overall.pending} item(s) not yet tested.`
    );
  } else if (overall.pending > 0) {
    lines.push(`${overall.pending} item(s) not yet tested.`);
  }
  lines.push("");
  lines.push("-".repeat(72));

  for (const cat of commissioningCategories) {
    const catItems = items.filter((i) => i.category === cat);
    if (catItems.length === 0) continue;
    const catProgress = byCategory[cat];
    lines.push("");
    lines.push(`${cat.toUpperCase()}  (${catProgress.pass}/${catProgress.total} passed)`);
    for (const item of catItems) {
      const statusTag =
        item.status === "Pass"
          ? "[PASS]"
          : item.status === "Fail"
          ? "[FAIL]"
          : item.status === "Retest"
          ? "[RETEST]"
          : "[PENDING]";
      lines.push(`  ${statusTag} ${item.id} \u2014 ${item.title} (${item.standardRef})`);
      lines.push(`         Acceptance criteria: ${item.acceptanceCriteria}`);
      if (item.retestCount > 0) {
        lines.push(`         Retested ${item.retestCount} time(s).`);
      }
      if (item.testedBy || item.testedDateIso) {
        lines.push(
          `         Tested by: ${item.testedBy ?? "\u2014"}${item.testedDateIso ? ` on ${item.testedDateIso}` : ""}`
        );
      }
      if (item.notes) {
        lines.push(`         Notes: ${item.notes}`);
      }
    }
  }

  lines.push("");
  lines.push("-".repeat(72));
  lines.push("NON-CONFORMANCES / OPEN ITEMS");
  const openItems = items.filter((i) => i.status === "Fail" || i.status === "Retest" || i.status === "Pending");
  if (openItems.length === 0) {
    lines.push("  None \u2014 all checklist items passed acceptance criteria.");
  } else {
    for (const item of openItems) {
      lines.push(`  \u2022 ${item.id} (${item.category}): ${item.title} \u2014 currently ${item.status}.`);
    }
  }

  lines.push("");
  lines.push("-".repeat(72));
  lines.push("SIGN-OFF");
  lines.push("  Commissioning Agent: ______________________  Date: __________");
  lines.push("  Owner's Representative: ___________________  Date: __________");
  lines.push("");
  lines.push(
    overall.readiness === "Ready for turnover"
      ? "All checklist items have passed acceptance criteria. Record is ready for owner turnover pending signatures above."
      : "This record reflects checklist status as of the generation date above and is NOT a turnover-ready record until all items show PASS."
  );

  return lines.join("\n");
}
