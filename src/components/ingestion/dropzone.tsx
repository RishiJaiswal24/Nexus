"use client";

import { useCallback, useRef, useState } from "react";
import { UploadCloud, Check, Loader2, AlertTriangle, ClipboardCheck } from "lucide-react";
import { pipelineStages, DocType, KbDocument, PipelineStage, documentTypeOptions, structuredMetadataFields } from "@/lib/ingestion-data";
import { docTypeIcon, docTypeColor } from "@/lib/doc-type-style";
import { runIngestionPipeline, classifyFileType } from "@/lib/ingestion/pipeline";
import { putDocument } from "@/lib/ingestion/db";

interface QueueItem {
  id: string;
  name: string;
  type: DocType | null;
  stageIndex: number;
  status: "processing" | "review" | "done" | "error" | "rejected";
  errorMessage?: string;
  pendingDoc?: KbDocument;
}

function stageIndexOf(stage: PipelineStage): number {
  return pipelineStages.findIndex((s) => s.key === stage);
}

export default function Dropzone({
  projectId,
  onIndexed,
}: {
  projectId: string;
  onIndexed: (doc: KbDocument) => void;
}) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const enqueue = useCallback(
    (files: FileList | File[]) => {
      Array.from(files).forEach((file) => {
        const queueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const { type, rejectionReason } = classifyFileType(file.name);

        if (!type) {
          setQueue((prev) => [
            ...prev,
            {
              id: queueId,
              name: file.name,
              type: null,
              stageIndex: 0,
              status: "rejected",
              errorMessage: rejectionReason,
            },
          ]);
          return;
        }

        const item: QueueItem = {
          id: queueId,
          name: file.name,
          type,
          stageIndex: 0,
          status: "processing",
        };
        setQueue((prev) => [...prev, item]);

        runIngestionPipeline(file, projectId, (stage) => {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === queueId ? { ...q, stageIndex: stageIndexOf(stage) } : q
            )
          );
        })
          .then((doc) => {
            // Land in "review" instead of auto-indexing: the classifier's
            // guess and extracted metadata are a starting point, not the
            // final word — the user confirms/edits before it's added to
            // the repository (see redesign doc, Document Management §).
            setQueue((prev) =>
              prev.map((q) =>
                q.id === queueId
                  ? { ...q, stageIndex: pipelineStages.length - 1, status: "review", pendingDoc: doc }
                  : q
              )
            );
          })
          .catch((err) => {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === queueId
                  ? {
                      ...q,
                      status: "error",
                      errorMessage:
                        err instanceof Error ? err.message : "Processing failed",
                    }
                  : q
              )
            );
          });
      });
    },
    [onIndexed, projectId]
  );

  async function confirmItem(queueId: string, finalDoc: KbDocument) {
    await putDocument(finalDoc);
    onIndexed(finalDoc);
    setQueue((prev) =>
      prev.map((q) => (q.id === queueId ? { ...q, status: "done", pendingDoc: undefined } : q))
    );
    setTimeout(() => {
      setQueue((prev) => prev.filter((q) => q.id !== queueId));
    }, 1800);
  }

  return (
    <div className="px-6 pt-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) enqueue(e.dataTransfer.files);
        }}
        className={`rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${
          dragOver ? "border-accent bg-accent-soft/40" : "border-paper-border bg-paper-card"
        }`}
      >
        <UploadCloud
          className={`mx-auto h-7 w-7 ${dragOver ? "text-accent" : "text-text-muted"}`}
          strokeWidth={1.5}
        />
        <p className="mt-3 text-[13.5px] text-text-primary">
          Drag files here, or{" "}
          <button
            onClick={() => inputRef.current?.click()}
            className="text-accent font-medium hover:underline"
          >
            browse
          </button>
        </p>
        <p className="mt-1 text-[12px] text-text-muted">
          PDF, Excel (.xlsx/.xls/.csv), Word (.docx only), or image files &mdash; specs, POs,
          submittals, drawings, photos. Text is genuinely extracted, classified, and chunked in
          your browser. Legacy .doc and other formats are rejected with a clear reason.
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.xlsx,.xls,.csv,.docx,.png,.jpg,.jpeg,.heic,.webp,.gif"
          className="hidden"
          onChange={(e) => e.target.files && enqueue(e.target.files)}
        />
      </div>

      {queue.length > 0 && (
        <div className="mt-4 space-y-2.5">
          {queue.map((item) => {
            const Icon = item.type ? docTypeIcon[item.type] : AlertTriangle;
            const done = item.status === "done";
            const errored = item.status === "error";
            const rejected = item.status === "rejected";
            const reviewing = item.status === "review";
            return (
              <div
                key={item.id}
                className="rounded-lg border border-paper-border bg-paper-card px-4 py-3"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 ${
                      item.type ? docTypeColor[item.type] : "text-signal-red bg-signal-red-soft"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                  <span className="text-[13px] text-text-primary truncate flex-1">
                    {item.name}
                  </span>
                  {rejected ? (
                    <span className="flex items-center gap-1 text-[11.5px] text-signal-red font-mono">
                      <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
                      Unsupported
                    </span>
                  ) : errored ? (
                    <span className="flex items-center gap-1 text-[11.5px] text-signal-red font-mono">
                      <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
                      Failed
                    </span>
                  ) : reviewing ? (
                    <span className="flex items-center gap-1 text-[11.5px] text-accent font-mono">
                      <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={2} />
                      Confirm details
                    </span>
                  ) : done ? (
                    <span className="flex items-center gap-1 text-[11.5px] text-signal-green font-mono">
                      <Check className="h-3.5 w-3.5" strokeWidth={2} />
                      Added to repository
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[11.5px] text-accent font-mono">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                      {pipelineStages[item.stageIndex]?.label ?? "Working"}
                    </span>
                  )}
                </div>
                {!rejected && !reviewing && (
                  <div className="mt-2.5 flex items-center gap-1">
                    {pipelineStages.map((s, i) => (
                      <div
                        key={s.key}
                        className={`h-1 flex-1 rounded-full ${
                          errored
                            ? i <= item.stageIndex
                              ? "bg-signal-red"
                              : "bg-paper-border"
                            : i <= item.stageIndex
                            ? "bg-accent"
                            : "bg-paper-border"
                        }`}
                      />
                    ))}
                  </div>
                )}
                {(errored || rejected) && item.errorMessage && (
                  <p className="mt-2 text-[11.5px] text-signal-red">{item.errorMessage}</p>
                )}
                {reviewing && item.pendingDoc && (
                  <ClassifyAndTagForm
                    doc={item.pendingDoc}
                    onConfirm={(finalDoc) => confirmItem(item.id, finalDoc)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ClassifyAndTagForm({
  doc,
  onConfirm,
}: {
  doc: KbDocument;
  onConfirm: (finalDoc: KbDocument) => void;
}) {
  const [classification, setClassification] = useState(doc.classification);
  const [fields, setFields] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const f of structuredMetadataFields) initial[f] = doc.metadata[f] ?? "";
    return initial;
  });
  const [saving, setSaving] = useState(false);

  function setField(key: string, value: string) {
    setFields((prev) => ({ ...prev, [key]: value }));
  }

  function handleConfirm() {
    setSaving(true);
    onConfirm({
      ...doc,
      classification,
      metadata: { ...doc.metadata, ...fields },
    });
  }

  return (
    <div className="mt-3 rounded-md border border-accent/25 bg-accent-soft/30 p-3 space-y-2.5">
      <p className="text-[11px] text-text-muted leading-snug">
        Classified as <span className="font-medium text-text-primary">{doc.classification}</span> (
        {doc.confidence}% confidence). Confirm the type and add metadata before this joins the repository.
      </p>

      <label className="block">
        <span className="block mb-1 text-[11px] font-medium text-text-primary">Document type</span>
        <select
          value={classification}
          onChange={(e) => setClassification(e.target.value)}
          className="w-full rounded-md border border-paper-border bg-white px-2.5 py-1.5 text-[12px]"
        >
          {!documentTypeOptions.includes(classification as (typeof documentTypeOptions)[number]) && (
            <option value={classification}>{classification} (AI suggested)</option>
          )}
          {documentTypeOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-2">
        {structuredMetadataFields.map((f) => (
          <label key={f} className="block">
            <span className="block mb-1 text-[11px] font-medium text-text-primary">{f}</span>
            <input
              value={fields[f]}
              onChange={(e) => setField(f, e.target.value)}
              className="w-full rounded-md border border-paper-border bg-white px-2.5 py-1.5 text-[12px]"
            />
          </label>
        ))}
      </div>

      <button
        onClick={handleConfirm}
        disabled={saving}
        className="w-full rounded-md bg-accent px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-accent/90 transition-colors disabled:opacity-60"
      >
        {saving ? "Adding…" : "Confirm & Add to Repository"}
      </button>
    </div>
  );
}
