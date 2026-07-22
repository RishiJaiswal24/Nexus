"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Library, UploadCloud, RotateCcw, Loader2 } from "lucide-react";
import { seedKbDocuments, KbDocument } from "@/lib/ingestion-data";
import KbStats from "@/components/ingestion/kb-stats";
import Dropzone from "@/components/ingestion/dropzone";
import LibraryTable from "@/components/ingestion/library-table";
import DocDetail from "@/components/ingestion/doc-detail";
import { getDocumentsByProject, seedIfEmpty, clearAll } from "@/lib/ingestion/db";

type Tab = "library" | "upload";

export default function IngestionPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [tab, setTab] = useState<Tab>("upload");
  const [documents, setDocuments] = useState<KbDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const existing = await getDocumentsByProject(projectId);
        if (cancelled) return;
        const sorted = [...existing].sort((a, b) => b.uploadedAtMs - a.uploadedAtMs);
        setDocuments(sorted);
        setSelectedId(sorted[0]?.id ?? null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  function handleIndexed(doc: KbDocument) {
    setDocuments((prev) => [doc, ...prev]);
    setSelectedId(doc.id);
    setTab("library");
  }

  async function handleReset() {
    if (!confirm("Clear this project's locally stored documents? This can't be undone.")) return;
    setResetting(true);
    // clearAll() wipes the whole shared documents collection (all projects) in
    // this prototype — a project-scoped delete would need a real backend
    // document store, which is future scope per the redesign doc.
    await clearAll();
    await seedIfEmpty(seedKbDocuments);
    setDocuments([]);
    setSelectedId(null);
    setResetting(false);
  }

  const selectedDoc = documents.find((d) => d.id === selectedId) ?? null;

  return (
    <div className="flex flex-col">
      <div className="border-b border-paper-border bg-paper-card px-6 pt-4">
        <div className="flex items-center justify-between">
          <Link
            href={`/projects/${projectId}`}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-accent transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
            Project Overview
          </Link>
          <button
            onClick={handleReset}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 text-[11.5px] text-text-muted hover:text-accent transition-colors disabled:opacity-50"
            title="Clear locally stored documents"
          >
            {resetting ? (
              <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} />
            ) : (
              <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
            )}
            Reset library
          </button>
        </div>

        <div className="mt-2">
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Documents</p>
          <h1 className="font-display font-semibold text-[20px] text-text-primary tracking-tight leading-snug">
            Project Document Repository
          </h1>
          <p className="mt-1 text-[12px] text-text-muted">
            Files are parsed, classified, chunked, and indexed in your browser. You confirm the type and add
            metadata before anything joins the repository — nothing gets analyzed without context.
          </p>
        </div>

        <div className="mt-4 flex gap-5">
          <TabButton
            active={tab === "upload"}
            onClick={() => setTab("upload")}
            icon={<UploadCloud className="h-[15px] w-[15px]" strokeWidth={1.75} />}
            label="Upload"
          />
          <TabButton
            active={tab === "library"}
            onClick={() => setTab("library")}
            icon={<Library className="h-[15px] w-[15px]" strokeWidth={1.75} />}
            label={`Library (${documents.length})`}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-text-muted text-[13px] gap-2">
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
          Loading document repository&hellip;
        </div>
      ) : tab === "upload" ? (
        <div>
          <div className="px-6 pt-5">
            <KbStats documents={documents} />
          </div>
          <Dropzone projectId={projectId} onIndexed={handleIndexed} />
          <div className="h-6" />
        </div>
      ) : (
        <div className="flex flex-1">
          <LibraryTable
            documents={documents}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
          <DocDetail
            doc={selectedDoc}
            documents={documents}
            onUpdate={(updated) => setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))}
            onClose={() => setSelectedId(null)}
          />
        </div>
      )}
    </div>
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
      className={`flex items-center gap-1.5 pb-3 text-[13px] border-b-2 transition-colors ${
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
