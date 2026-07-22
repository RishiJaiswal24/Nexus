"use client";

import { FileText, FilePenLine, Info } from "lucide-react";
import { SourceDoc } from "@/lib/rfi-data";

export default function SourcesPanel({
  sources,
  activeSourceId,
  setActiveSourceId,
  onDraftRfi,
}: {
  sources: SourceDoc[];
  activeSourceId: string | null;
  setActiveSourceId: (id: string) => void;
  onDraftRfi: (source: SourceDoc) => void;
}) {
  const activeSource = sources.find((s) => s.id === activeSourceId) ?? sources[0] ?? null;

  return (
    <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-paper-border bg-paper">
      <div className="px-5 pt-5 pb-3">
        <h3 className="font-display font-semibold text-[13.5px] text-text-primary">
          Sources
        </h3>
        <p className="mt-0.5 text-[12px] text-text-muted">
          Cited in the most recent answer
        </p>
      </div>

      <div className="flex-1 px-5 space-y-2.5 pb-4">
        {sources.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setActiveSourceId(s.id)}
            className={`w-full text-left rounded-lg border p-3.5 transition-colors ${
              activeSourceId === s.id
                ? "border-accent bg-accent-soft/60"
                : "border-paper-border bg-paper-card hover:border-accent/30"
            }`}
          >
            <div className="flex items-start gap-2">
              <span className="font-mono text-[10px] shrink-0 h-4 w-4 rounded-[3px] bg-accent text-white flex items-center justify-center mt-0.5">
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] font-medium text-text-primary leading-snug">
                  {s.title}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-text-muted">
                  <FileText className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                  {s.docType} &middot; {s.page}
                </p>
                <p className="mt-1.5 text-[11.5px] text-text-muted leading-snug">
                  {s.snippet}
                </p>
              </div>
            </div>
          </button>
        ))}
        {sources.length === 0 && (
          <div className="flex flex-col items-center text-center gap-2 pt-8 px-2">
            <Info className="h-5 w-5 text-text-muted" strokeWidth={1.5} />
            <p className="text-[12px] text-text-muted leading-relaxed">
              No sources yet &mdash; ask a question and matching passages from
              the knowledge base will show up here.
            </p>
          </div>
        )}
      </div>

      <div className="px-5 py-4 border-t border-paper-border">
        <button
          onClick={() => activeSource && onDraftRfi(activeSource)}
          disabled={!activeSource}
          className="w-full flex items-center justify-center gap-2 rounded-md bg-ink text-white text-[12.5px] font-medium py-2.5 hover:bg-ink/90 transition-colors disabled:opacity-40"
        >
          <FilePenLine className="h-3.5 w-3.5" strokeWidth={1.75} />
          Draft an RFI from this
        </button>
      </div>
    </aside>
  );
}
