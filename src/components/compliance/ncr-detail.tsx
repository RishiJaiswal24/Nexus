"use client";

import { useState } from "react";
import Link from "next/link";
import { X, ClipboardList, MessagesSquare, FileDown, Check, Ban, PenLine, History, ArrowUpRight } from "lucide-react";
import { DeviationRecord } from "@/lib/compliance-data";
import { deviationStatusStyle, severityStyle, statusStyle } from "@/lib/compliance-style";
import { CrossLinkMatch } from "@/lib/cross-link";
import { RfiRecord } from "@/lib/rfi-data";
import { openPrintableReport } from "@/lib/print-report";
import { buildSingleNcrReportHtml } from "@/lib/compliance-report-html";

const STATUS_OPTIONS: DeviationRecord["status"][] = ["Open", "Under Review", "Resolved", "Closed"];
const OVERRIDE_STATUS_OPTIONS: NonNullable<DeviationRecord["overriddenStatus"]>[] = [
  "Compliant",
  "Deviation",
  "Needs Review",
  "Not Demonstrated",
];

export default function NcrDetail({
  record,
  onClose,
  onStatusChange,
  onAssignOwner,
  onReviewDecision,
  onAddComment,
  onConvertToRfi,
  reviewerName,
  onReviewerNameChange,
  linkedRfis = [],
}: {
  record: DeviationRecord | null;
  onClose: () => void;
  onStatusChange: (id: string, status: DeviationRecord["status"]) => void;
  onAssignOwner: (id: string, owner: string) => void;
  onReviewDecision: (
    id: string,
    decision: NonNullable<DeviationRecord["reviewDecision"]>,
    overriddenStatus?: DeviationRecord["overriddenStatus"],
    justification?: string
  ) => void;
  onAddComment: (id: string, text: string) => void;
  onConvertToRfi: (record: DeviationRecord) => void;
  reviewerName: string;
  onReviewerNameChange: (name: string) => void;
  linkedRfis?: CrossLinkMatch<RfiRecord>[];
}) {
  const [ownerDraft, setOwnerDraft] = useState("");
  const [commentDraft, setCommentDraft] = useState("");
  const [pendingDecision, setPendingDecision] = useState<"Rejected" | "Overridden" | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<NonNullable<DeviationRecord["overriddenStatus"]>>("Compliant");
  const [justificationDraft, setJustificationDraft] = useState("");

  if (!record) {
    return (
      <aside className="hidden lg:flex w-[28rem] xl:w-[32rem] shrink-0 flex-col border-l border-paper-border bg-paper items-center justify-center px-6 text-center min-h-[420px]">
        <ClipboardList className="h-6 w-6 text-text-muted mb-2" strokeWidth={1.5} />
        <p className="text-[12.5px] text-text-muted leading-relaxed">
          Select an NCR to see the full compliance report and audit trail.
        </p>
      </aside>
    );
  }

  function resetReviewDraft() {
    setPendingDecision(null);
    setJustificationDraft("");
  }

  function submitOwner() {
    if (!ownerDraft.trim() || !record) return;
    onAssignOwner(record.id, ownerDraft.trim());
    setOwnerDraft("");
  }

  function submitComment() {
    if (!commentDraft.trim() || !record) return;
    onAddComment(record.id, commentDraft.trim());
    setCommentDraft("");
  }

  function submitDecision(decision: "Accepted" | "Rejected" | "Overridden") {
    if (!record) return;
    if (decision === "Accepted") {
      onReviewDecision(record.id, "Accepted");
      return;
    }
    if (!justificationDraft.trim()) return; // justification required for Reject/Override
    onReviewDecision(
      record.id,
      decision,
      decision === "Overridden" ? overrideStatus : undefined,
      justificationDraft.trim()
    );
    resetReviewDraft();
  }

  return (
    <aside className="hidden lg:flex w-[28rem] xl:w-[32rem] shrink-0 flex-col border-l border-paper-border bg-paper overflow-y-auto">
      <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] text-text-muted">{record.id}</p>
          <h3 className="mt-0.5 font-display font-semibold text-[13.5px] text-text-primary leading-snug">
            {record.title}
          </h3>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="shrink-0 h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-paper-card"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>

      <div className="px-5 pb-3 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${severityStyle[record.severity]}`}
        >
          {record.severity}
        </span>
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${statusStyle[record.findingStatus]}`}
        >
          {record.findingStatus}
        </span>
        <span className="text-[10.5px] font-mono uppercase tracking-wide text-text-muted">
          {record.assessmentMethod === "AI" ? "AI-assessed" : record.assessmentMethod === "Unmatched" ? "No evidence" : "Deterministic"}
        </span>
        <span className="text-[11.5px] text-text-muted">
          Flagged {record.dateFlagged} by {record.flaggedBy}
        </span>
      </div>

      {/* Reviewer identity — stands in for a login. Every action taken below is attributed to this name. */}
      <div className="px-5 pb-3">
        <input
          value={reviewerName}
          onChange={(e) => onReviewerNameChange(e.target.value)}
          placeholder="Your name (attributed on every action below)"
          className="w-full rounded-md border border-paper-border bg-paper-card px-3 py-1.5 text-[12px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent/50"
        />
      </div>

      <div className="flex-1 px-5 pt-1 space-y-3.5 pb-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Requirement
          </p>
          <div className="rounded-lg border border-paper-border bg-paper-card p-3.5">
            <p className="text-[12.5px] text-text-primary leading-snug">{record.requirementText}</p>
            <p className="mt-2 text-[11px] text-text-muted">{record.specClauseId ? `Clause ${record.specClauseId} · ` : ""}{record.specTitle}</p>
          </div>
        </div>

        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Found in submittal
          </p>
          <div className="rounded-lg border border-paper-border bg-paper-card p-3.5">
            <p className="text-[12.5px] text-text-primary leading-snug">{record.targetSnippet}</p>
            <p className="mt-2 text-[11px] text-text-muted">
              {record.targetTitle} &middot; {record.targetKind}
            </p>
          </div>
        </div>

        {record.report && (
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
              Compliance report
            </p>
            <p className="text-[12.5px] text-text-primary leading-relaxed whitespace-pre-wrap">
              {record.report}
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

        {/* Human review — accept/reject/override the automated finding, with mandatory justification for anything other than acceptance. */}
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Engineering review
          </p>
          {record.reviewDecision ? (
            <div className="rounded-lg border border-paper-border bg-paper-card p-3.5 space-y-1">
              <p className="text-[12.5px] text-text-primary">
                {record.reviewDecision === "Accepted"
                  ? "Accepted the automated finding."
                  : record.reviewDecision === "Rejected"
                  ? "Rejected the automated finding."
                  : `Overrode the finding to "${record.overriddenStatus}".`}
              </p>
              {record.overrideJustification && (
                <p className="text-[11.5px] text-text-muted leading-relaxed">{record.overrideJustification}</p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-1.5">
                <button
                  onClick={() => submitDecision("Accepted")}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-md bg-signal-green-soft text-signal-green text-[11.5px] font-medium py-1.5 hover:opacity-80 transition-opacity"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Accept
                </button>
                <button
                  onClick={() => setPendingDecision(pendingDecision === "Rejected" ? null : "Rejected")}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-md text-[11.5px] font-medium py-1.5 transition-colors ${
                    pendingDecision === "Rejected"
                      ? "bg-signal-red text-white"
                      : "bg-signal-red-soft text-signal-red hover:opacity-80"
                  }`}
                >
                  <Ban className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Reject
                </button>
                <button
                  onClick={() => setPendingDecision(pendingDecision === "Overridden" ? null : "Overridden")}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-md text-[11.5px] font-medium py-1.5 transition-colors ${
                    pendingDecision === "Overridden" ? "bg-ink text-white" : "bg-paper-card border border-paper-border text-text-primary hover:border-accent/40"
                  }`}
                >
                  <PenLine className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Override
                </button>
              </div>
              {pendingDecision && (
                <div className="rounded-lg border border-paper-border bg-paper-card p-3 space-y-2">
                  {pendingDecision === "Overridden" && (
                    <select
                      value={overrideStatus}
                      onChange={(e) => setOverrideStatus(e.target.value as NonNullable<DeviationRecord["overriddenStatus"]>)}
                      className="w-full rounded-md border border-paper-border bg-paper px-2 py-1 text-[12px] text-text-primary"
                    >
                      {OVERRIDE_STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}
                  <textarea
                    value={justificationDraft}
                    onChange={(e) => setJustificationDraft(e.target.value)}
                    placeholder={
                      pendingDecision === "Rejected"
                        ? "Required: why this isn't actually a finding..."
                        : "Required: engineering justification for the override..."
                    }
                    rows={3}
                    className="w-full rounded-md border border-paper-border bg-paper px-2.5 py-1.5 text-[12px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent/50 resize-none"
                  />
                  <button
                    onClick={() => submitDecision(pendingDecision)}
                    disabled={!justificationDraft.trim()}
                    className="w-full rounded-md bg-ink text-white text-[12px] font-medium py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Confirm {pendingDecision === "Rejected" ? "rejection" : "override"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Owner assignment */}
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">Owner</p>
          {record.owner ? (
            <div className="flex items-center justify-between rounded-lg border border-paper-border bg-paper-card px-3 py-2">
              <span className="text-[12.5px] text-text-primary">{record.owner}</span>
              <button
                onClick={() => setOwnerDraft(record.owner ?? "")}
                className="text-[11px] text-accent hover:underline"
              >
                Reassign
              </button>
            </div>
          ) : null}
          {(!record.owner || ownerDraft) && (
            <div className="mt-1.5 flex gap-1.5">
              <input
                value={ownerDraft}
                onChange={(e) => setOwnerDraft(e.target.value)}
                placeholder="Assign to..."
                className="flex-1 rounded-md border border-paper-border bg-paper-card px-2.5 py-1.5 text-[12px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent/50"
              />
              <button
                onClick={submitOwner}
                disabled={!ownerDraft.trim()}
                className="rounded-md border border-paper-border bg-paper-card px-3 text-[12px] font-medium text-text-primary hover:border-accent/40 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Assign
              </button>
            </div>
          )}
        </div>

        {/* Comments */}
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Comments {record.comments.length > 0 ? `(${record.comments.length})` : ""}
          </p>
          {record.comments.length > 0 && (
            <div className="space-y-2 mb-2">
              {record.comments.map((c) => (
                <div key={c.id} className="rounded-lg border border-paper-border bg-paper-card p-2.5">
                  <p className="text-[12px] text-text-primary leading-snug">{c.text}</p>
                  <p className="mt-1 text-[10.5px] text-text-muted">
                    {c.author} &middot; {c.at}
                  </p>
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-1.5">
            <input
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitComment();
              }}
              placeholder="Add a comment..."
              className="flex-1 rounded-md border border-paper-border bg-paper-card px-2.5 py-1.5 text-[12px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent/50"
            />
            <button
              onClick={submitComment}
              disabled={!commentDraft.trim()}
              className="rounded-md border border-paper-border bg-paper-card px-3 text-[12px] font-medium text-text-primary hover:border-accent/40 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Post
            </button>
          </div>
        </div>

        {/* Audit trail */}
        {record.history.length > 0 && (
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5 flex items-center gap-1.5">
              <History className="h-3 w-3" strokeWidth={1.75} />
              Audit trail
            </p>
            <div className="space-y-1.5 border-l border-paper-border pl-3">
              {record.history.map((h, i) => (
                <div key={i} className="text-[11.5px] leading-snug">
                  <span className="text-text-primary">{h.action}</span>
                  <span className="text-text-muted"> — {h.by}, {h.at}</span>
                  {h.detail && <p className="text-text-muted mt-0.5">{h.detail}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {linkedRfis.length > 0 && (
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
              Cross-module signals
            </p>
            <div className="space-y-1.5">
              {linkedRfis.map((m) => (
                <Link
                  key={m.record.id}
                  href="/modules/rfi-intelligence"
                  className="flex items-start gap-2 rounded-md border border-accent/30 bg-accent-soft/40 px-3 py-2 hover:border-accent/60 transition-colors"
                >
                  <MessagesSquare className="h-3.5 w-3.5 mt-0.5 shrink-0 text-accent" strokeWidth={1.75} />
                  <span className="text-[11.5px] text-text-primary leading-snug">
                    Linked RFI: <span className="font-medium">{m.record.id}</span> &mdash;{" "}
                    {m.record.title}
                    <span className="block text-[10.5px] text-text-muted mt-0.5">
                      Same discipline{m.sharedTerms.length > 0 ? ` + shared terms: ${m.sharedTerms.join(", ")}` : ""}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="px-5 py-4 border-t border-paper-border space-y-3">
        <div>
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
                    ? deviationStatusStyle[s]
                    : "bg-paper-card text-text-muted border border-paper-border hover:border-accent/40"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        {record.linkedRfiId ? (
          <p className="text-[11.5px] text-text-muted">
            Converted to <span className="font-medium text-text-primary">{record.linkedRfiId}</span>
          </p>
        ) : (
          <button
            onClick={() => onConvertToRfi(record)}
            className="w-full flex items-center justify-center gap-2 rounded-md border border-paper-border bg-paper-card text-text-primary text-[12.5px] font-medium py-2 hover:border-accent/40 transition-colors"
          >
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            Convert to RFI
          </button>
        )}
        <button
          onClick={() => openPrintableReport(`NCR ${record.id}`, buildSingleNcrReportHtml(record))}
          className="w-full flex items-center justify-center gap-2 rounded-md border border-paper-border bg-paper-card text-text-primary text-[12.5px] font-medium py-2 hover:border-accent/40 transition-colors"
        >
          <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} />
          Export report (PDF)
        </button>
      </div>
    </aside>
  );
}
