"use client";

import { X, ClipboardList, ArrowUpRight } from "lucide-react";
import { RiskLogRecord, RiskLogStatus } from "@/lib/schedule-data";
import { riskLogStatusStyle, riskLevelStyle } from "@/lib/schedule-style";

const STATUS_OPTIONS: RiskLogStatus[] = ["Open", "Mitigating", "Resolved", "Accepted"];

export default function RiskDetail({
  record,
  onClose,
  onStatusChange,
  onViewActivity,
}: {
  record: RiskLogRecord | null;
  onClose: () => void;
  onStatusChange: (id: string, status: RiskLogStatus) => void;
  /** Jumps back to the Schedule tab with the source activity selected. */
  onViewActivity?: (activityId: string) => void;
}) {
  if (!record) {
    return (
      <aside className="hidden lg:flex w-[28rem] xl:w-[32rem] shrink-0 flex-col border-l border-paper-border bg-paper items-center justify-center px-6 text-center min-h-[420px]">
        <ClipboardList className="h-6 w-6 text-text-muted mb-2" strokeWidth={1.5} />
        <p className="text-[12.5px] text-text-muted leading-relaxed">
          Select a risk to see the full mitigation plan and audit trail.
        </p>
      </aside>
    );
  }

  return (
    <aside className="hidden lg:flex w-[28rem] xl:w-[32rem] shrink-0 flex-col border-l border-paper-border bg-paper">
      <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] text-text-muted">{record.id}</p>
          <h3 className="mt-0.5 font-display font-semibold text-[13.5px] text-text-primary leading-snug">
            {record.activityName}
          </h3>
          <p className="mt-0.5 font-mono text-[10.5px] text-text-muted">{record.activityId}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onViewActivity && (
            <button
              onClick={() => onViewActivity(record.activityId)}
              className="inline-flex items-center gap-1 rounded-md border border-paper-border px-2 py-1 text-[11px] font-medium text-text-primary hover:border-accent/40 transition-colors"
              title="Open this risk's activity in the Schedule tab"
            >
              <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} />
              View activity
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close"
            className="h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-paper-card"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="px-5 pb-3 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${riskLevelStyle[record.riskLevel]}`}
        >
          {record.riskLevel} &middot; {record.riskScore}/100
        </span>
        <span className="text-[11.5px] text-text-muted">
          Flagged {record.dateFlagged} by {record.flaggedBy}
        </span>
      </div>

      <div className="flex-1 px-5 pt-1 space-y-3.5 pb-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-paper-border bg-paper-card p-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">Window</p>
            <p className="mt-1 text-[12.5px] font-medium text-text-primary">
              {record.startDate} &rarr; {record.finishDate}
            </p>
          </div>
          <div className="rounded-lg border border-paper-border bg-paper-card p-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">Total float</p>
            <p className="mt-1 text-[13px] font-medium text-text-primary tabular-nums">
              {record.totalFloat} day{record.totalFloat === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Risk factors
          </p>
          <ul className="space-y-1.5">
            {record.riskFactors.map((f, i) => (
              <li
                key={i}
                className="rounded-lg border border-paper-border bg-paper-card p-3 text-[12.5px] text-text-primary leading-snug"
              >
                {f}
              </li>
            ))}
          </ul>
        </div>

        {record.mitigationPlan && (
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
              Mitigation plan
            </p>
            <p className="text-[12.5px] text-text-primary leading-relaxed whitespace-pre-wrap">
              {record.mitigationPlan}
            </p>
          </div>
        )}

        {record.resolutionNote && (
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
              Resolution
            </p>
            <p className="text-[12.5px] text-text-muted leading-relaxed">{record.resolutionNote}</p>
          </div>
        )}
      </div>

      <div className="px-5 py-4 border-t border-paper-border">
        <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted mb-1.5">
          Update status
        </p>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onStatusChange(record.id, s)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-mono uppercase tracking-wide transition-colors ${
                record.status === s
                  ? riskLogStatusStyle[s]
                  : "bg-paper-card text-text-muted border border-paper-border hover:border-accent/40"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
