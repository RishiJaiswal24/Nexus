import { ScanSummary } from "@/lib/compliance-engine";
import { complianceScanSaving } from "@/lib/time-saved";

export default function ScanSummaryStrip({
  summary,
  documentCount,
  elapsedMs,
}: {
  summary: ScanSummary;
  /** Number of Module 1 documents this scan actually ran over — used for the time-saved estimate below. */
  documentCount?: number;
  /** Real measured wall-clock duration of the scan, in ms. */
  elapsedMs?: number | null;
}) {
  const scoreColor =
    summary.score >= 90 ? "text-signal-green" : summary.score >= 70 ? "text-signal-amber" : "text-signal-red";

  const saving =
    elapsedMs != null && summary.total > 0
      ? complianceScanSaving(summary.total, documentCount ?? 0, elapsedMs)
      : null;

  return (
    <div className="rounded-lg border border-ink-border bg-ink bg-grid overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <span className="font-mono text-[10.5px] uppercase tracking-widest text-text-inverse-muted">
          Compliance scan
        </span>
        <span className="font-mono text-[10.5px] uppercase tracking-widest text-signal-green flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-signal-green" />
          Live over Module 1 knowledge base
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-ink-border/70 border-t border-ink-border/70">
        <div className="px-5 py-4">
          <div className={`font-mono text-2xl tabular-nums ${scoreColor}`}>{summary.score}</div>
          <div className="mt-1 text-[11.5px] text-text-inverse-muted leading-snug">compliance score</div>
        </div>
        <Stat value={summary.total} label="requirements checked" />
        <Stat value={summary.deviations} label="deviations" />
        <Stat value={summary.needsReview} label="needs review" />
        <Stat value={summary.notDemonstrated} label="not demonstrated" />
        <Stat value={summary.critical} label="critical" />
      </div>
      {saving && (
        <div className="border-t border-ink-border/70 px-5 py-2.5 text-[11.5px] text-text-inverse-muted">
          Checked {summary.total} requirements across {documentCount ?? 0} document
          {documentCount === 1 ? "" : "s"} in <span className="text-white font-medium">{saving.aiLabel}</span>{" "}
          &mdash; an estimated{" "}
          <span className="text-white font-medium">{saving.manualLabel}</span> of manual
          spec-vs-submittal review, saved.
        </div>
      )}
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="px-5 py-4">
      <div className="font-mono text-2xl text-white tabular-nums">{value}</div>
      <div className="mt-1 text-[11.5px] text-text-inverse-muted leading-snug">{label}</div>
    </div>
  );
}
