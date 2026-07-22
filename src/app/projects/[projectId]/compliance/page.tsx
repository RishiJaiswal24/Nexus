"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  ScanSearch,
  ClipboardList,
  FileStack,
  ShieldCheck,
  FileCheck2,
  Layers,
  ArrowRight,
} from "lucide-react";
import { seedKbDocuments, KbDocument } from "@/lib/ingestion-data";
import { getAllDocuments, seedIfEmpty } from "@/lib/ingestion/db";
import { ComplianceCheck, DeviationRecord, ComplianceRun } from "@/lib/compliance-data";
import { RfiRecord } from "@/lib/rfi-data";
import { runComplianceScan, summarizeScan, deterministicReport, diffRuns, ScanProgress } from "@/lib/compliance-engine";
import { isObsolete, latestRevision } from "@/lib/revision";
import ScanSummaryStrip from "@/components/compliance/scan-summary";
import CheckTable from "@/components/compliance/check-table";
import CheckDetail from "@/components/compliance/check-detail";
import NcrLog from "@/components/compliance/ncr-log";
import NcrDetail from "@/components/compliance/ncr-detail";
import EmptyState from "@/components/empty-state";
import { findLinkedRfis } from "@/lib/cross-link";
import { openPrintableReport } from "@/lib/print-report";
import { buildFullComplianceReportHtml } from "@/lib/compliance-report-html";

type Tab = "setup" | "scan" | "ncr";

// Documents with these classifications default into the "reference" bucket
// when the picker first loads — the user can still move anything either
// way before running the check.
const DEFAULT_REFERENCE_CLASSIFICATIONS = new Set(["Specification"]);

export default function CompliancePage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [tab, setTab] = useState<Tab>("setup");
  const [documents, setDocuments] = useState<KbDocument[]>([]);
  const [referenceIds, setReferenceIds] = useState<Set<string>>(new Set());
  const [targetIds, setTargetIds] = useState<Set<string>>(new Set());

  const [selectedCheckId, setSelectedCheckId] = useState<string | null>(null);
  const [deviations, setDeviations] = useState<DeviationRecord[]>([]);
  const [selectedNcrId, setSelectedNcrId] = useState<string | null>(null);
  const [flaggingId, setFlaggingId] = useState<string | null>(null);
  const [rfis, setRfis] = useState<RfiRecord[]>([]);
  const [scanElapsedMs, setScanElapsedMs] = useState<number | null>(null);
  const [reviewerName, setReviewerName] = useState("");

  const [checks, setChecks] = useState<ComplianceCheck[]>([]);
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);
  const [scanning, setScanning] = useState(false);
  const [activeRun, setActiveRun] = useState<ComplianceRun | null>(null);
  const [pastRuns, setPastRuns] = useState<ComplianceRun[]>([]);

  useEffect(() => {
    fetch(`/api/rfi`)
      .then((r) => r.json())
      .then((data) => Array.isArray(data.records) && setRfis(data.records))
      .catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const existing = await getAllDocuments();
        const docs = existing.length > 0 ? existing : await seedIfEmpty(seedKbDocuments);
        setDocuments(docs);
        setReferenceIds(new Set(docs.filter((d) => DEFAULT_REFERENCE_CLASSIFICATIONS.has(d.classification)).map((d) => d.id)));
        setTargetIds(new Set(docs.filter((d) => !DEFAULT_REFERENCE_CLASSIFICATIONS.has(d.classification)).map((d) => d.id)));
      } catch {
        setDocuments(seedKbDocuments);
      }
    })();
  }, []);

  useEffect(() => {
    fetch(`/api/compliance/deviations?projectId=${projectId}`)
      .then((r) => r.json())
      .then((data) => Array.isArray(data.records) && setDeviations(data.records))
      .catch(() => {});
  }, [projectId]);

  useEffect(() => {
    fetch(`/api/compliance/runs?projectId=${projectId}`)
      .then((r) => r.json())
      .then((data) => Array.isArray(data.records) && setPastRuns(data.records))
      .catch(() => {});
  }, [projectId]);

  const referenceDocs = documents.filter((d) => referenceIds.has(d.id));
  const targetDocs = documents.filter((d) => targetIds.has(d.id));

  function toggle(setFn: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) {
    setFn((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function runCheck() {
    if (referenceDocs.length === 0 || targetDocs.length === 0 || scanning) return;
    setScanning(true);
    setTab("scan");
    setChecks([]);
    setScanProgress({ done: 0, total: 0 });

    const startedAt = performance.now();
    const scoped = [...referenceDocs, ...targetDocs];
    const result = await runComplianceScan(scoped, (progress) => setScanProgress(progress));
    setChecks(result);
    setScanProgress(null);
    setScanElapsedMs(performance.now() - startedAt);
    setScanning(false);

    try {
      const res = await fetch("/api/compliance/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          referenceDocIds: referenceDocs.map((d) => d.id),
          referenceDocLabels: referenceDocs.map((d) => `${d.name} (${d.metadata["Revision"] ?? d.classification})`),
          targetDocIds: targetDocs.map((d) => d.id),
          targetDocLabels: targetDocs.map((d) => `${d.name} (${d.classification})`),
          checkCount: result.length,
          checks: result,
        }),
      });
      const data = await res.json();
      if (res.ok && data.record) {
        setActiveRun(data.record);
        setPastRuns((prev) => [data.record, ...prev]);
      }
    } catch {
      // Non-fatal — the scan results are still shown even if the run record fails to persist.
    }
  }

  /** Re-runs a past compliance run against whatever the latest revision of
   * each of its documents is now, and diffs the new results against the
   * ones on file — surfacing what got resolved, what's newly introduced,
   * and what's unchanged between the two revisions. */
  async function handleReRunWithLatest(run: ComplianceRun) {
    if (scanning) return;
    const byId = new Map(documents.map((d) => [d.id, d]));
    const resolveLatest = (ids: string[]) =>
      ids
        .map((id) => {
          const d = byId.get(id);
          return d ? latestRevision(documents, d) : null;
        })
        .filter((d): d is KbDocument => d !== null);

    const refDocs = resolveLatest(run.referenceDocIds);
    const targetDocsLatest = resolveLatest(run.targetDocIds);
    if (refDocs.length === 0 || targetDocsLatest.length === 0) return;

    setReferenceIds(new Set(refDocs.map((d) => d.id)));
    setTargetIds(new Set(targetDocsLatest.map((d) => d.id)));
    setTab("scan");
    setScanning(true);
    setChecks([]);
    setScanProgress({ done: 0, total: 0 });

    const startedAt = performance.now();
    const scoped = [...refDocs, ...targetDocsLatest];
    const result = await runComplianceScan(scoped, (progress) => setScanProgress(progress));
    const changeSummary = diffRuns(run.checks ?? [], result);
    setChecks(result);
    setScanProgress(null);
    setScanElapsedMs(performance.now() - startedAt);
    setScanning(false);

    try {
      const res = await fetch("/api/compliance/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          referenceDocIds: refDocs.map((d) => d.id),
          referenceDocLabels: refDocs.map((d) => `${d.name} (${d.metadata["Revision"] ?? d.classification})`),
          targetDocIds: targetDocsLatest.map((d) => d.id),
          targetDocLabels: targetDocsLatest.map((d) => `${d.name} (${d.classification})`),
          checkCount: result.length,
          checks: result,
          previousRunId: run.id,
          changeSummary,
        }),
      });
      const data = await res.json();
      if (res.ok && data.record) {
        setActiveRun(data.record);
        setPastRuns((prev) => [data.record, ...prev]);
      }
    } catch {
      // Non-fatal — the scan results are still shown even if the run record fails to persist.
    }
  }

  const summary = useMemo(() => summarizeScan(checks), [checks]);
  const selectedCheck = checks.find((c) => c.id === selectedCheckId) ?? null;
  const selectedNcr = deviations.find((d) => d.id === selectedNcrId) ?? null;
  const flaggedCheckIds = new Set(deviations.map((d) => d.checkId));

  async function handleFlag(check: ComplianceCheck) {
    if (flaggingId) return;
    setFlaggingId(check.id);

    let report: string;
    try {
      const res = await fetch("/api/compliance/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requirementText: check.requirementText,
          discipline: check.discipline,
          status: check.status,
          severity: check.severity,
          specTitle: check.spec.title,
          specPage: check.spec.page,
          specSnippet: check.spec.snippet,
          targetTitle: check.target?.title ?? "Unmatched",
          targetKind: check.target?.kind ?? "Other",
          targetPage: check.target?.page ?? "",
          targetSnippet: check.target?.snippet ?? "",
          note: check.note,
        }),
      });
      const data = await res.json();
      if (!res.ok || typeof data.text !== "string") throw new Error(data?.error);
      report = data.text;
    } catch {
      report = deterministicReport(check);
    }

    try {
      const res = await fetch("/api/compliance/deviations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          complianceRunId: activeRun?.id,
          checkId: check.id,
          title: `${check.discipline}: ${check.parameterLabel}`,
          discipline: check.discipline,
          severity: check.severity,
          requirementText: check.requirementText,
          parameterLabel: check.parameterLabel,
          specTitle: check.spec.title,
          specSnippet: check.spec.snippet,
          specClauseId: check.spec.clauseId,
          specDocId: check.spec.docId,
          targetTitle: check.target?.title ?? "No matching document",
          targetSnippet: check.target?.snippet ?? "",
          targetKind: check.target?.kind ?? "Other",
          targetDocId: check.target?.docId,
          flaggedBy: reviewerName.trim() || "Unassigned reviewer",
          report,
          checkStatus: check.status,
          assessmentMethod: check.assessmentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error);
      setDeviations((prev) => [data.record, ...prev]);
      setSelectedNcrId(data.record.id);
      setTab("ncr");
    } catch {
      // Backend unreachable — leave the check selected rather than losing the report silently.
    } finally {
      setFlaggingId(null);
    }
  }

  async function handleStatusChange(id: string, status: DeviationRecord["status"]) {
    setDeviations((prev) => prev.map((d) => (d.id === id ? { ...d, status } : d)));
    try {
      const res = await fetch(`/api/compliance/deviations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, actor: reviewerName.trim() || "Unassigned reviewer" }),
      });
      const data = await res.json();
      if (res.ok && data.record) setDeviations((prev) => prev.map((d) => (d.id === id ? data.record : d)));
    } catch {
      // Optimistic update stands even if the backend write fails.
    }
  }

  async function handleAssignOwner(id: string, owner: string) {
    try {
      const res = await fetch(`/api/compliance/deviations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, actor: reviewerName.trim() || "Unassigned reviewer" }),
      });
      const data = await res.json();
      if (res.ok && data.record) setDeviations((prev) => prev.map((d) => (d.id === id ? data.record : d)));
    } catch {
      // Backend unreachable — leave as-is rather than losing the owner's name.
    }
  }

  async function handleReviewDecision(
    id: string,
    reviewDecision: NonNullable<DeviationRecord["reviewDecision"]>,
    overriddenStatus?: DeviationRecord["overriddenStatus"],
    overrideJustification?: string
  ) {
    const actor = reviewerName.trim() || "Unassigned reviewer";
    try {
      const res = await fetch(`/api/compliance/deviations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewDecision,
          overriddenStatus,
          overrideJustification,
          // Rejecting or overriding a false-positive finding closes it out;
          // accepting leaves the normal Open/Under Review lifecycle alone.
          ...(reviewDecision === "Rejected" ? { status: "Closed" as const } : {}),
          actor,
        }),
      });
      const data = await res.json();
      if (res.ok && data.record) setDeviations((prev) => prev.map((d) => (d.id === id ? data.record : d)));
    } catch {
      // Backend unreachable — the reviewer will need to retry.
    }
  }

  async function handleAddComment(id: string, text: string) {
    const actor = reviewerName.trim() || "Unassigned reviewer";
    try {
      const res = await fetch(`/api/compliance/deviations/${id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author: actor, text }),
      });
      const data = await res.json();
      if (res.ok && data.record) setDeviations((prev) => prev.map((d) => (d.id === id ? data.record : d)));
    } catch {
      // Backend unreachable — the reviewer will need to retry.
    }
  }

  /** Converts an NCR/manual-review record into an RFI, carrying the
   * requirement, evidence, source documents, and severity over instead of
   * making the reviewer retype them. */
  async function handleConvertToRfi(record: DeviationRecord) {
    if (record.linkedRfiId) return;
    const actor = reviewerName.trim() || "Unassigned reviewer";
    const question = [
      `Requirement${record.specClauseId ? ` (Clause ${record.specClauseId})` : ""}: "${record.requirementText}"`,
      `Source: ${record.specTitle}`,
      "",
      `Found in submittal: "${record.targetSnippet || "\u2014"}"`,
      `(${record.targetTitle} \u00b7 ${record.targetKind})`,
      "",
      `Compliance finding: ${record.findingStatus} (${record.assessmentMethod}). ${record.report ?? ""}`.trim(),
    ].join("\n");

    try {
      const res = await fetch("/api/rfi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          title: record.title,
          discipline: record.discipline,
          submittedBy: actor,
          specDocId: record.specDocId,
          drawingDocId: record.targetKind === "Shop Drawing" ? record.targetDocId : undefined,
          question,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error);
      setRfis((prev) => [data.record, ...prev]);
      const patchRes = await fetch(`/api/compliance/deviations/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkedRfiId: data.record.id, actor }),
      });
      const patchData = await patchRes.json();
      if (patchRes.ok && patchData.record) {
        setDeviations((prev) => prev.map((d) => (d.id === record.id ? patchData.record : d)));
      }
    } catch {
      // Non-fatal — the reviewer can retry the conversion.
    }
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-paper-border bg-paper-card px-6 pt-4">
        <Link
          href={`/projects/${projectId}`}
          className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-accent transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
          Project Overview
        </Link>

        <div className="mt-2">
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Compliance</p>
          <h1 className="font-display font-semibold text-[20px] text-text-primary tracking-tight leading-snug">
            Specification &amp; Quality Compliance
          </h1>
        </div>

        <div className="mt-4 flex gap-5">
          <TabButton active={tab === "setup"} onClick={() => setTab("setup")} icon={<Layers className="h-[15px] w-[15px]" strokeWidth={1.75} />} label="Compare Documents" />
          <TabButton
            active={tab === "scan"}
            onClick={() => setTab("scan")}
            icon={<ScanSearch className="h-[15px] w-[15px]" strokeWidth={1.75} />}
            label={`Results${checks.length ? ` (${checks.length})` : ""}`}
          />
          <TabButton
            active={tab === "ncr"}
            onClick={() => setTab("ncr")}
            icon={<ClipboardList className="h-[15px] w-[15px]" strokeWidth={1.75} />}
            label={`NCR Log${deviations.length ? ` (${deviations.length})` : ""}`}
          />
        </div>
      </div>

      {tab === "setup" && (
        <div className="px-6 py-5 max-w-4xl space-y-6">
          {documents.length === 0 ? (
            <EmptyState
              icon={FileStack}
              title="No documents in the repository yet"
              description="Compliance compares reference documents (specs, standards, drawings) against target documents (submittals, POs, shop drawings) from the project's Document Repository. Upload some there first."
              action={{ label: "Go to Documents", onClick: () => (window.location.href = `/projects/${projectId}/ingestion`) }}
            />
          ) : (
            <>
              <p className="text-[13px] text-text-muted leading-relaxed">
                Choose what to check <span className="font-medium text-text-primary">against</span> (reference
                documents — client spec, standards, approved drawings) and what to{" "}
                <span className="font-medium text-text-primary">check</span> (target documents — vendor
                submittals, shop drawings, POs, inspection reports). Every result will show exactly what it was
                compared against.
              </p>

              <DocPicker
                title="Step 1 · Reference documents"
                hint="Compared against these"
                docs={documents}
                selected={referenceIds}
                onToggle={(id) => toggle(setReferenceIds, id)}
              />

              <div className="flex items-center gap-2 text-text-muted">
                <div className="h-px flex-1 bg-paper-border" />
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                <div className="h-px flex-1 bg-paper-border" />
              </div>

              <DocPicker
                title="Step 2 · Target documents"
                hint="Checked for compliance"
                docs={documents}
                selected={targetIds}
                onToggle={(id) => toggle(setTargetIds, id)}
              />

              <div className="flex items-center justify-between pt-2 border-t border-paper-border">
                <p className="text-[12px] text-text-muted font-mono">
                  {referenceDocs.length} reference &middot; {targetDocs.length} target
                </p>
                <button
                  onClick={runCheck}
                  disabled={referenceDocs.length === 0 || targetDocs.length === 0 || scanning}
                  className="flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-[13px] font-medium text-white hover:bg-accent/90 transition-colors disabled:opacity-50"
                >
                  <FileCheck2 className="h-4 w-4" strokeWidth={1.75} />
                  {scanning ? "Running…" : "Run Compliance Check"}
                </button>
              </div>

              {pastRuns.length > 0 && (
                <div className="pt-2">
                  <p className="text-[11px] font-mono uppercase tracking-wide text-text-muted mb-1.5">
                    Previous runs
                  </p>
                  <div className="space-y-1.5">
                    {pastRuns.slice(0, 5).map((run) => {
                      const byId = new Map(documents.map((d) => [d.id, d]));
                      const hasNewerRevision = [...run.referenceDocIds, ...run.targetDocIds].some((id) => {
                        const d = byId.get(id);
                        return d ? latestRevision(documents, d).id !== d.id : false;
                      });
                      return (
                        <div key={run.id} className="flex items-center justify-between gap-3">
                          <p className="text-[12px] text-text-muted min-w-0">
                            {run.runAt} &middot; {run.referenceDocLabels.join(", ")} vs {run.targetDocLabels.join(", ")}{" "}
                            &middot; {run.checkCount} checks
                            {run.changeSummary && (
                              <span className="ml-1.5 text-signal-amber">
                                &middot; vs previous: {run.changeSummary.resolved} resolved, {run.changeSummary.introduced} introduced
                              </span>
                            )}
                          </p>
                          {hasNewerRevision && (
                            <button
                              onClick={() => handleReRunWithLatest(run)}
                              disabled={scanning}
                              className="shrink-0 rounded-md border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent hover:bg-accent/10 transition-colors disabled:opacity-50"
                            >
                              Re-check with latest revisions
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === "scan" && (
        <>
          <div className="px-6 pt-4">
            {activeRun && (
              <div className="mb-3 rounded-md border border-accent/25 bg-accent-soft/40 px-3.5 py-2 text-[12px] text-text-primary">
                <span className="font-medium">Compared against:</span> {activeRun.referenceDocLabels.join(", ")}{" "}
                <span className="text-text-muted">vs.</span> {activeRun.targetDocLabels.join(", ")}
              </div>
            )}
            {activeRun?.changeSummary && (
              <div className="mb-3 rounded-md border border-signal-amber/30 bg-signal-amber-soft px-3.5 py-2 text-[12px] text-text-primary">
                <span className="font-medium">Change impact vs. previous revision:</span>{" "}
                {activeRun.changeSummary.resolved} resolved &middot; {activeRun.changeSummary.introduced} newly introduced &middot;{" "}
                {activeRun.changeSummary.unchanged} unchanged
              </div>
            )}
            {scanProgress && scanProgress.total > 0 && (
              <div className="mb-3 flex items-center gap-3 text-[12px] text-text-muted">
                <div className="h-1.5 flex-1 rounded-full bg-paper-border overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all"
                    style={{ width: `${Math.round((scanProgress.done / scanProgress.total) * 100)}%` }}
                  />
                </div>
                <span className="font-mono whitespace-nowrap">
                  Scanning {scanProgress.done}/{scanProgress.total} requirements
                </span>
              </div>
            )}
            <ScanSummaryStrip summary={summary} documentCount={referenceDocs.length + targetDocs.length} elapsedMs={scanElapsedMs} />
          </div>
          <div className="flex flex-1">
            {checks.length === 0 && !scanning ? (
              <EmptyState
                icon={ScanSearch}
                title="No results yet"
                description="Pick reference and target documents in Compare Documents, then run the check."
                action={{ label: "Compare Documents", onClick: () => setTab("setup") }}
              />
            ) : (
              <>
                <CheckTable checks={checks} selectedId={selectedCheckId} onSelect={setSelectedCheckId} />
                <CheckDetail
                  check={selectedCheck}
                  onFlag={handleFlag}
                  flagging={flaggingId === selectedCheck?.id}
                  alreadyFlagged={selectedCheck ? flaggedCheckIds.has(selectedCheck.id) : false}
                />
              </>
            )}
          </div>
        </>
      )}

      {tab === "ncr" && (
        <div className="flex flex-1">
          {deviations.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No NCRs on file yet"
              description="Flag a deviation from a compliance run and it will show up here with its full report and audit trail."
              action={{ label: "Compare Documents", onClick: () => setTab("setup") }}
            />
          ) : (
            <>
              <NcrLog
                records={deviations}
                selectedId={selectedNcrId}
                onSelect={setSelectedNcrId}
                onExportAll={() =>
                  openPrintableReport(
                    "Compliance Report",
                    buildFullComplianceReportHtml(deviations, summary, documents.length, scanElapsedMs)
                  )
                }
              />
              <NcrDetail
                record={selectedNcr}
                onClose={() => setSelectedNcrId(null)}
                onStatusChange={handleStatusChange}
                onAssignOwner={handleAssignOwner}
                onReviewDecision={handleReviewDecision}
                onAddComment={handleAddComment}
                onConvertToRfi={handleConvertToRfi}
                reviewerName={reviewerName}
                onReviewerNameChange={setReviewerName}
                linkedRfis={selectedNcr ? findLinkedRfis(selectedNcr, rfis) : []}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function DocPicker({
  title,
  hint,
  docs,
  selected,
  onToggle,
}: {
  title: string;
  hint: string;
  docs: KbDocument[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <h3 className="font-display font-semibold text-[13.5px] text-text-primary">{title}</h3>
        <span className="text-[11px] font-mono text-text-muted">{hint}</span>
      </div>
      <div className="rounded-md border border-paper-border divide-y divide-paper-border max-h-56 overflow-y-auto">
        {docs.map((d) => (
          <label
            key={d.id}
            className="flex items-center gap-2.5 px-3 py-2 text-[12.5px] hover:bg-paper cursor-pointer transition-colors"
          >
            <input
              type="checkbox"
              checked={selected.has(d.id)}
              onChange={() => onToggle(d.id)}
              className="h-3.5 w-3.5 accent-accent"
            />
            <span className="min-w-0 flex-1 truncate text-text-primary">{d.name}</span>
            {isObsolete(docs, d) && (
              <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide text-signal-amber bg-signal-amber-soft">
                Superseded
              </span>
            )}
            <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide text-text-muted bg-paper-border/50">
              {d.classification}
            </span>
            {d.metadata["Revision"] && (
              <span className="shrink-0 text-[10.5px] font-mono text-text-muted">{d.metadata["Revision"]}</span>
            )}
          </label>
        ))}
      </div>
    </div>
  );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 pb-3 text-[13px] border-b-2 transition-colors ${
        active ? "border-accent text-text-primary font-medium" : "border-transparent text-text-muted hover:text-text-primary"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
