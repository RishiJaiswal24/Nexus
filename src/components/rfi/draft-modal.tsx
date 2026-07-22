"use client";

import { useState } from "react";
import { X, Copy, Check, Plus } from "lucide-react";

export default function DraftModal({
  title,
  body,
  onClose,
  onAddToLog,
}: {
  title: string;
  body: string;
  onClose: () => void;
  onAddToLog?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard may be unavailable in this environment — fail silently
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg border border-paper-border bg-paper-card shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-paper-border px-5 py-3.5">
          <h3 className="font-display font-semibold text-[13.5px] text-text-primary">
            {title}
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-paper"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto px-5 py-4">
          <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-text-primary">
            {body}
          </pre>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-paper-border px-5 py-3.5">
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-border px-3 py-2 text-[12.5px] font-medium text-text-primary hover:border-accent/40 transition-colors"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-signal-green" strokeWidth={2} />
            ) : (
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          {onAddToLog && (
            <button
              onClick={onAddToLog}
              className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Add to RFI log
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
