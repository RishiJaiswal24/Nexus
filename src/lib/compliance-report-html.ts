import { DeviationRecord } from "@/lib/compliance-data";
import { ScanSummary } from "@/lib/compliance-engine";
import { escapeHtml } from "@/lib/print-report";
import { singleCheckSaving, complianceScanSaving } from "@/lib/time-saved";

const SEVERITY_CLASS: Record<string, string> = {
  Critical: "critical",
  Major: "major",
  Minor: "minor",
  Info: "minor",
};

function ncrCard(d: DeviationRecord): string {
  return `
    <div class="card">
      <span class="pill ${SEVERITY_CLASS[d.severity] ?? "minor"}">${escapeHtml(d.severity)}</span>
      <span class="pill" style="background:#eceef1;color:#4b5057;">${escapeHtml(d.status)}</span>
      <span class="pill" style="background:#eceef1;color:#4b5057;">${escapeHtml(d.findingStatus)} &middot; ${escapeHtml(d.assessmentMethod)}</span>
      <p style="margin-top:8px;font-weight:600;">${escapeHtml(d.title)}</p>
      <p class="cap">${escapeHtml(d.discipline)} &middot; flagged ${escapeHtml(d.dateFlagged)} by ${escapeHtml(
    d.flaggedBy
  )}${d.owner ? ` &middot; owner: ${escapeHtml(d.owner)}` : ""}</p>
      <p style="margin-top:8px;">${escapeHtml(d.requirementText)}</p>
      <p class="cap">Spec: ${escapeHtml(d.specTitle)}${d.specClauseId ? ` (Clause ${escapeHtml(d.specClauseId)})` : ""}</p>
      <p style="margin-top:8px;">${escapeHtml(d.targetSnippet || "\u2014")}</p>
      <p class="cap">${escapeHtml(d.targetTitle)} &middot; ${escapeHtml(d.targetKind)}</p>
      ${
        d.report
          ? `<p style="margin-top:10px;white-space:pre-wrap;">${escapeHtml(d.report)}</p>`
          : ""
      }
      ${
        d.reviewDecision
          ? `<p style="margin-top:10px;font-weight:600;">Engineering review: ${escapeHtml(d.reviewDecision)}${
              d.overriddenStatus ? ` &rarr; ${escapeHtml(d.overriddenStatus)}` : ""
            }</p>${
              d.overrideJustification
                ? `<p style="color:#4b5057;">${escapeHtml(d.overrideJustification)}</p>`
                : ""
            }`
          : ""
      }
      ${
        d.comments.length > 0
          ? `<p style="margin-top:10px;font-weight:600;">Comments</p>${d.comments
              .map(
                (c) =>
                  `<p style="color:#4b5057;">${escapeHtml(c.text)} <span class="cap">— ${escapeHtml(c.author)}, ${escapeHtml(c.at)}</span></p>`
              )
              .join("")}`
          : ""
      }
      ${
        d.history.length > 0
          ? `<p style="margin-top:10px;font-weight:600;">Audit trail</p>${d.history
              .map(
                (h) =>
                  `<p style="color:#4b5057;">${escapeHtml(h.action)} — ${escapeHtml(h.by)}, ${escapeHtml(h.at)}${
                    h.detail ? `: ${escapeHtml(h.detail)}` : ""
                  }</p>`
              )
              .join("")}`
          : ""
      }
    </div>`;
}

/** Single-NCR printable report (one deviation, its own "Save as PDF" export). */
export function buildSingleNcrReportHtml(record: DeviationRecord, elapsedMs = 1200): string {
  const saving = singleCheckSaving(elapsedMs);
  return `
    <div class="letterhead">
      <div>
        <h1>Compliance Deviation Report</h1>
        <div class="sub">${escapeHtml(record.id)} &middot; Meridian Data Center &mdash; Phase 2</div>
      </div>
      <div class="meta">Generated ${new Date().toLocaleString()}</div>
    </div>

    <h2>Deviation</h2>
    ${ncrCard(record)}

    ${
      record.resolutionNote
        ? `<h2>Resolution</h2><div class="card"><p>${escapeHtml(record.resolutionNote)}</p></div>`
        : ""
    }

    <div class="saved">
      Generated in <b>${saving.aiLabel}</b> &mdash; an estimated <b>${saving.manualLabel}</b> of
      manual spec-vs-submittal cross-checking, saved.
    </div>
    <div class="footer">Specification &amp; Quality Compliance Agent &middot; Module 02 &middot; Nexus</div>
  `;
}

/** Full compliance report across every NCR currently on file. */
export function buildFullComplianceReportHtml(
  deviations: DeviationRecord[],
  summary: ScanSummary,
  documentCount: number,
  elapsedMs: number | null
): string {
  const saving =
    elapsedMs != null && summary.total > 0
      ? complianceScanSaving(summary.total, documentCount, elapsedMs)
      : null;

  return `
    <div class="letterhead">
      <div>
        <h1>Specification &amp; Quality Compliance Report</h1>
        <div class="sub">Meridian Data Center &mdash; Phase 2</div>
      </div>
      <div class="meta">Generated ${new Date().toLocaleString()}</div>
    </div>

    <h2>Scan summary</h2>
    <table>
      <tr><th>Compliance score</th><th>Requirements checked</th><th>Deviations</th><th>Needs review</th><th>Not demonstrated</th><th>Critical</th></tr>
      <tr>
        <td>${summary.score}</td>
        <td>${summary.total}</td>
        <td>${summary.deviations}</td>
        <td>${summary.needsReview}</td>
        <td>${summary.notDemonstrated}</td>
        <td>${summary.critical}</td>
      </tr>
    </table>

    <h2>Non-conformances (${deviations.length})</h2>
    ${deviations.length ? deviations.map(ncrCard).join("") : `<p style="color:#6b7280;font-size:12.5px;">No NCRs on file.</p>`}

    ${
      saving
        ? `<div class="saved">Checked ${summary.total} requirements across ${documentCount} document${
            documentCount === 1 ? "" : "s"
          } in <b>${saving.aiLabel}</b> &mdash; an estimated <b>${saving.manualLabel}</b> of manual
           spec-vs-submittal review, saved.</div>`
        : ""
    }
    <div class="footer">Specification &amp; Quality Compliance Agent &middot; Module 02 &middot; Nexus</div>
  `;
}
