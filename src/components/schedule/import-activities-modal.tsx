"use client";

import { useRef, useState } from "react";
import { X, Loader2, Upload, CheckCircle2, AlertTriangle } from "lucide-react";
import { ScheduleActivity } from "@/lib/schedule-data";

interface ImportSummary {
  imported: number;
  updated: number;
  records: ScheduleActivity[];
  errors: string[];
  warnings?: string[];
}

export default function ImportActivitiesModal({
  projectId,
  scheduleId,
  onClose,
  onImported,
}: {
  projectId?: string;
  scheduleId?: string;
  onClose: () => void;
  onImported: (records: ScheduleActivity[]) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setFileName(file.name);
    setError(null);
    setResult(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (projectId) formData.append("projectId", projectId);
      if (scheduleId) formData.append("scheduleId", scheduleId);
      const res = await fetch("/api/schedule/activities/import", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Import failed");
      setResult(data);
      if (Array.isArray(data.records) && data.records.length > 0) {
        onImported(data.records);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 py-8" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg border border-paper-border bg-paper-card shadow-xl flex flex-col max-h-full"
      >
        <div className="flex items-center justify-between border-b border-paper-border px-5 py-3.5 shrink-0">
          <h3 className="font-display font-semibold text-[13.5px] text-text-primary">
            Import activities (CSV / XLSX)
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-paper"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-3.5">
          <p className="text-[12.5px] text-text-muted leading-relaxed">
            Expected columns: <span className="font-mono text-text-primary">Activity ID</span> (optional — blank
            rows are created new, matching IDs are updated), <span className="font-mono text-text-primary">Activity Name</span>,{" "}
            <span className="font-mono text-text-primary">Start</span>,{" "}
            <span className="font-mono text-text-primary">Finish</span>,{" "}
            <span className="font-mono text-text-primary">Duration</span>,{" "}
            <span className="font-mono text-text-primary">Predecessors</span>,{" "}
            <span className="font-mono text-text-primary">% Complete</span>,{" "}
            <span className="font-mono text-text-primary">Trade</span>.
          </p>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-paper-border bg-paper px-4 py-8 text-center cursor-pointer hover:border-accent/40 transition-colors"
          >
            <Upload className="h-5 w-5 text-text-muted" strokeWidth={1.75} />
            <p className="text-[12.5px] text-text-primary">
              {fileName ? fileName : "Click to choose a .csv or .xlsx file"}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </div>

          {uploading && (
            <div className="flex items-center gap-2 text-[12.5px] text-text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
              Importing…
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-md bg-signal-red-soft px-3 py-2.5 text-[12.5px] text-signal-red">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" strokeWidth={1.75} />
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-md bg-signal-green-soft px-3 py-2.5 text-[12.5px] text-signal-green flex items-start gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>
                {result.imported} created, {result.updated} updated.
                {result.errors.length > 0 && ` ${result.errors.length} row(s) skipped.`}
              </span>
            </div>
          )}

          {result && result.errors.length > 0 && (
            <ul className="space-y-1 max-h-32 overflow-y-auto">
              {result.errors.map((e, i) => (
                <li key={i} className="text-[11.5px] text-signal-amber">
                  {e}
                </li>
              ))}
            </ul>
          )}

          {result && result.warnings && result.warnings.length > 0 && (
            <div className="rounded-md bg-signal-amber-soft px-3 py-2.5 text-[12px] text-signal-amber flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" strokeWidth={1.75} />
              <div>
                <p className="font-medium">
                  {result.warnings.length} dependenc{result.warnings.length === 1 ? "y" : "ies"} could
                  not be linked
                </p>
                <ul className="mt-1 space-y-1">
                  {result.warnings.map((w, i) => (
                    <li key={i} className="text-[11.5px] leading-snug">
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-paper-border px-5 py-3.5 shrink-0">
          <button
            onClick={onClose}
            className="rounded-md border border-paper-border px-3 py-2 text-[12.5px] font-medium text-text-primary hover:border-accent/40 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
