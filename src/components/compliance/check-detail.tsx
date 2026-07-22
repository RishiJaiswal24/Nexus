"use client";

import { ShieldCheck, FlagTriangleRight, Loader2 } from "lucide-react";
import { ComplianceCheck } from "@/lib/compliance-data";
import { statusStyle, severityStyle } from "@/lib/compliance-style";

export default function CheckDetail({
  check,
  onFlag,
  flagging,
  alreadyFlagged,
}: {
  check: ComplianceCheck | null;
  onFlag: (check: ComplianceCheck) => void;
  flagging: boolean;
  alreadyFlagged: boolean;
}) {
  if (!check) {
    return (
      <aside className="hidden lg:flex w-[28rem] xl:w-[32rem] shrink-0 flex-col border-l border-paper-border bg-paper items-center justify-center px-6 text-center min-h-[420px]">
        <ShieldCheck className="h-6 w-6 text-text-muted mb-2" strokeWidth={1.5} />
        <p className="text-[12.5px] text-text-muted leading-relaxed">
          Select a requirement to compare the spec passage against what was
          submitted.
        </p>
      </aside>
    );
  }

  return (
    <aside className="hidden lg:flex w-[28rem] xl:w-[32rem] shrink-0 flex-col border-l border-paper-border bg-paper">
      <div className="px-5 pt-5 pb-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${statusStyle[check.status]}`}
          >
            {check.status}
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${severityStyle[check.severity]}`}
          >
            {check.severity}
          </span>
        </div>
        <p className="mt-2 text-[15px] font-display font-semibold text-text-primary leading-snug">
          {check.parameterLabel}
        </p>
        <p className="mt-1 text-[11px] font-mono uppercase tracking-wide text-text-muted">
          {check.discipline} &middot; {check.requirementType.replace(/_/g, " ")} &middot; {check.assessmentMethod === "AI" ? "AI-assessed" : check.assessmentMethod === "Unmatched" ? "No evidence" : "Deterministic"}
        </p>
      </div>

      <div className="flex-1 px-5 pb-4 space-y-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Requirement text
          </p>
          <div className="rounded-lg border border-paper-border bg-paper-card p-3.5">
            <p className="text-[12.5px] text-text-primary leading-snug">
              {check.requirementText}
            </p>
            <p className="mt-2 text-[11px] text-text-muted">
              {check.spec.clauseId ? `Clause ${check.spec.clauseId} · ` : ""}{check.spec.title} &middot; {check.spec.page}
            </p>
          </div>
        </div>

        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Checked against
          </p>
          {check.target ? (
            <div className="rounded-lg border border-paper-border bg-paper-card p-3.5">
              <p className="text-[12.5px] text-text-primary leading-snug">
                {check.target.snippet}
              </p>
              <p className="mt-2 text-[11px] text-text-muted">
                {check.target.title} &middot; {check.target.kind} &middot; {check.target.page}
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-paper-border bg-paper-card p-3.5">
              <p className="text-[12px] text-text-muted">
                No matching passage found in any indexed PO, shop drawing, or
                vendor submittal.
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-paper-border bg-paper-card p-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">Match confidence</p>
            <p className="mt-1 text-[13px] font-medium text-text-primary tabular-nums">
              {check.target ? `${check.matchConfidence}%` : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-paper-border bg-paper-card p-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">Comparison confidence</p>
            <p className="mt-1 text-[13px] font-medium text-text-primary tabular-nums">
              {check.comparisonConfidence}%
            </p>
          </div>
        </div>
        <p className="text-[11.5px] text-text-muted leading-relaxed -mt-2">{check.matchReason}</p>

        {(check.specValue || check.targetValue) && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-paper-border bg-paper-card p-3">
              <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">Required</p>
              <p className="mt-1 text-[13px] font-medium text-text-primary tabular-nums">
                {check.specValue?.raw ?? "—"}
              </p>
            </div>
            <div className="rounded-lg border border-paper-border bg-paper-card p-3">
              <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">Vendor offered</p>
              <p className="mt-1 text-[13px] font-medium text-text-primary tabular-nums">
                {check.targetValue?.raw ?? "—"}
              </p>
            </div>
          </div>
        )}

        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Note
          </p>
          <p className="text-[12.5px] text-text-muted leading-relaxed">{check.note}</p>
        </div>
      </div>

      <div className="px-5 py-4 border-t border-paper-border">
        {check.status === "Compliant" ? (
          <div className="w-full flex items-center justify-center gap-2 rounded-md bg-signal-green-soft text-signal-green text-[12.5px] font-medium py-2.5">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            Verified compliant
          </div>
        ) : check.status === "Needs Review" ? (
          <button
            onClick={() => onFlag(check)}
            disabled={flagging || alreadyFlagged}
            className="w-full flex items-center justify-center gap-2 rounded-md bg-signal-amber text-white text-[12.5px] font-medium py-2.5 hover:bg-signal-amber/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {flagging ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <FlagTriangleRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {alreadyFlagged ? "Assigned for manual review" : "Assign manual review"}
          </button>
        ) : check.status === "Not Demonstrated" ? (
          <button
            onClick={() => onFlag(check)}
            disabled={flagging || alreadyFlagged}
            className="w-full flex items-center justify-center gap-2 rounded-md bg-accent text-white text-[12.5px] font-medium py-2.5 hover:bg-accent/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {flagging ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <FlagTriangleRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {alreadyFlagged ? "Assigned — evidence requested" : "Request evidence"}
          </button>
        ) : (
          <button
            onClick={() => onFlag(check)}
            disabled={flagging || alreadyFlagged}
            className="w-full flex items-center justify-center gap-2 rounded-md bg-ink text-white text-[12.5px] font-medium py-2.5 hover:bg-ink/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {flagging ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <FlagTriangleRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {alreadyFlagged ? "Already flagged as NCR" : "Create NCR"}
          </button>
        )}
      </div>
    </aside>
  );
}
