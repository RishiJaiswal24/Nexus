"use client";

import { useEffect, useState } from "react";
import { FileSearch, X, Layers, Download, AlertTriangle, FileText, History } from "lucide-react";
import { KbDocument } from "@/lib/ingestion-data";
import { docTypeIcon, docTypeColor } from "@/lib/doc-type-style";
import { getBlob, putDocument } from "@/lib/ingestion/db";
import { formatRelativeUpload } from "@/lib/ingestion/format";
import { findSupersedingDoc, revisionChain } from "@/lib/revision";

type DetailTab = "chunks" | "text";

export default function DocDetail({
  doc,
  documents,
  onUpdate,
  onClose,
}: {
  doc: KbDocument | null;
  documents: KbDocument[];
  onUpdate: (doc: KbDocument) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<DetailTab>("chunks");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [lastDocId, setLastDocId] = useState<string | null | undefined>(doc?.id);
  const [savingSupersedes, setSavingSupersedes] = useState(false);

  // Reset the active tab when the selected document changes. This mirrors
  // the doc/id during render rather than in an effect, per React's
  // "adjusting state when a prop changes" guidance — it avoids an extra
  // render pass.
  if (doc?.id !== lastDocId) {
    setLastDocId(doc?.id);
    setTab("chunks");
    setDownloadUrl(null);
  }

  useEffect(() => {
    if (!doc || !doc.hasOriginal) return;
    let revoke: string | null = null;
    getBlob(doc.id).then((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        revoke = url;
        setDownloadUrl(url);
      }
    });
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [doc]);

  async function setSupersedes(targetId: string) {
    if (!doc) return;
    setSavingSupersedes(true);
    const updated: KbDocument = { ...doc, supersedesDocId: targetId || undefined };
    try {
      await putDocument(updated);
      onUpdate(updated);
    } catch {
      // Backend unreachable — leave as-is rather than losing the edit silently.
    } finally {
      setSavingSupersedes(false);
    }
  }

  if (!doc) {
    return (
      <aside className="hidden lg:flex w-[26rem] xl:w-[30rem] shrink-0 flex-col border-l border-paper-border bg-paper items-center justify-center px-6 text-center min-h-[420px]">
        <FileSearch className="h-6 w-6 text-text-muted mb-2" strokeWidth={1.5} />
        <p className="text-[12.5px] text-text-muted leading-relaxed">
          Select a document to see extracted metadata and chunk preview.
        </p>
      </aside>
    );
  }

  const Icon = docTypeIcon[doc.type];

  return (
    <aside className="hidden lg:flex w-[26rem] xl:w-[30rem] shrink-0 flex-col border-l border-paper-border bg-paper">
      <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className={`h-8 w-8 rounded-md flex items-center justify-center shrink-0 ${docTypeColor[doc.type]}`}>
            <Icon className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-[13px] text-text-primary leading-snug break-words">
              {doc.name}
            </h3>
            <p className="mt-0.5 text-[11.5px] text-text-muted">
              {doc.sizeLabel} &middot; {doc.pages} {doc.pages === 1 ? "page" : "pages"} &middot;{" "}
              {formatRelativeUpload(doc.uploadedAtMs)}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="shrink-0 h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-paper-card"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>

      <div className="px-5 pb-3">
        <div className="flex items-center justify-between rounded-md bg-paper-card border border-paper-border px-3 py-2">
          <span className="text-[12px] text-text-primary font-medium">{doc.classification}</span>
          <span className="font-mono text-[11px] text-signal-green">
            {doc.confidence}% confidence
          </span>
        </div>
        {downloadUrl && (
          <a
            href={downloadUrl}
            download={doc.name}
            className="mt-2 flex items-center justify-center gap-1.5 rounded-md border border-paper-border bg-paper-card px-3 py-1.5 text-[12px] text-text-primary hover:border-accent/50 hover:text-accent transition-colors"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            View / download original
          </a>
        )}
        {doc.warning && (
          <div className="mt-2 flex items-start gap-1.5 rounded-md bg-signal-amber-soft px-3 py-2 text-[11px] text-signal-amber leading-snug">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-[1px]" strokeWidth={1.75} />
            {doc.warning}
          </div>
        )}
      </div>

      <div className="px-5 pb-3">
        <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-2 flex items-center gap-1.5">
          <History className="h-3 w-3" strokeWidth={1.75} />
          Revision control
        </p>
        {(() => {
          const superseding = findSupersedingDoc(documents, doc);
          const chain = revisionChain(documents, doc);
          // Anything already in this doc's own prior-revision chain, or the
          // doc itself, would create a cycle if picked as "supersedes".
          const excluded = new Set([doc.id, ...chain.map((d) => d.id)]);
          const candidates = documents.filter(
            (d) => d.classification === doc.classification && !excluded.has(d.id)
          );
          return (
            <div className="space-y-2">
              {superseding && (
                <div className="flex items-start gap-1.5 rounded-md bg-signal-amber-soft px-3 py-2 text-[11px] text-signal-amber leading-snug">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-[1px]" strokeWidth={1.75} />
                  Superseded by {superseding.name} ({superseding.metadata["Revision"] ?? superseding.metadata["Approval Stage"] ?? "newer revision"})
                </div>
              )}
              {chain.length > 0 && (
                <p className="text-[11px] text-text-muted">
                  Replaces {chain.length} earlier revision{chain.length === 1 ? "" : "s"}: {chain.map((d) => d.metadata["Revision"] ?? d.name).join(" → ")}
                </p>
              )}
              <div>
                <label className="text-[11px] text-text-muted">This document replaces (optional)</label>
                <select
                  value={doc.supersedesDocId ?? ""}
                  onChange={(e) => setSupersedes(e.target.value)}
                  disabled={savingSupersedes}
                  className="mt-1 w-full rounded-md border border-paper-border bg-paper-card px-2.5 py-1.5 text-[12px] text-text-primary disabled:opacity-50"
                >
                  <option value="">— none —</option>
                  {candidates.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.metadata["Revision"] ? `(${d.metadata["Revision"]})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          );
        })()}
      </div>

      <div className="px-5 pb-3">
        <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-2">
          Extracted metadata
        </p>
        <dl className="space-y-1.5">
          {Object.entries(doc.metadata).map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 text-[12px]">
              <dt className="text-text-muted shrink-0">{k}</dt>
              <dd className="text-text-primary text-right truncate">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="px-5 flex gap-4 border-b border-paper-border">
        <TabButton
          active={tab === "chunks"}
          onClick={() => setTab("chunks")}
          icon={<Layers className="h-3 w-3" strokeWidth={2} />}
          label={`Chunks (${doc.chunkCount})`}
        />
        <TabButton
          active={tab === "text"}
          onClick={() => setTab("text")}
          icon={<FileText className="h-3 w-3" strokeWidth={2} />}
          label="Extracted text"
        />
      </div>

      {tab === "chunks" ? (
        <div className="flex-1 px-5 pt-3 space-y-2.5 pb-4">
          {doc.chunks.map((c) => (
            <div key={c.id} className="rounded-lg border border-paper-border bg-paper-card p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-text-primary">{c.heading}</span>
                <span className="font-mono text-[10.5px] text-text-muted">{c.tokens} tok</span>
              </div>
              <p className="mt-1.5 text-[11.5px] text-text-muted leading-snug">{c.preview}</p>
            </div>
          ))}
          {doc.chunks.length === 0 && (
            <p className="text-[12px] text-text-muted">
              No chunk preview available for this document.
            </p>
          )}
        </div>
      ) : (
        <div className="flex-1 px-5 pt-3 pb-4">
          {doc.extractedText ? (
            <pre className="whitespace-pre-wrap break-words text-[11.5px] text-text-primary leading-relaxed font-body">
              {doc.extractedText}
            </pre>
          ) : (
            <p className="text-[12px] text-text-muted">
              No extracted text stored for this document (seed/demo record, or extraction
              found no legible text).
            </p>
          )}
        </div>
      )}
    </aside>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 pb-2 pt-3 text-[11.5px] border-b-2 transition-colors ${
        active
          ? "border-accent text-text-primary font-medium"
          : "border-transparent text-text-muted hover:text-text-primary"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
