"use client";

import { X, Download, Loader2 } from "lucide-react";

export default function SummaryModal({
  text,
  loading,
  onClose,
}: {
  text: string | null;
  loading: boolean;
  onClose: () => void;
}) {
  function handleDownload() {
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "as-commissioned-summary.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 py-8" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-lg border border-paper-border bg-paper-card shadow-xl flex flex-col max-h-full"
      >
        <div className="flex items-center justify-between border-b border-paper-border px-5 py-3.5 shrink-0">
          <h3 className="font-display font-semibold text-[13.5px] text-text-primary">As-commissioned summary</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownload}
              disabled={!text}
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-border px-2.5 py-1.5 text-[12px] font-medium text-text-primary hover:border-accent/40 transition-colors disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              Download .txt
            </button>
            <button
              onClick={onClose}
              aria-label="Close"
              className="h-7 w-7 flex items-center justify-center rounded text-text-muted hover:bg-paper"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          {loading || !text ? (
            <div className="flex items-center gap-2 text-[12.5px] text-text-muted">
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              Generating summary from current checklist status...
            </div>
          ) : (
            <pre className="whitespace-pre-wrap font-mono text-[11.5px] text-text-primary leading-relaxed">
              {text}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
