"use client";

import { useState } from "react";
import { X, Loader2, Settings } from "lucide-react";
import { ScheduleSettings, CalendarType, DEFAULT_WORKING_DAYS } from "@/lib/schedule-data";

const CALENDARS: { value: CalendarType; label: string }[] = [
  { value: "5-day", label: "5-day (Mon\u2013Fri)" },
  { value: "6-day", label: "6-day (Mon\u2013Sat)" },
  { value: "7-day", label: "7-day (every day)" },
];

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function ScheduleSettingsModal({
  settings,
  onClose,
  onSave,
}: {
  settings: ScheduleSettings;
  onClose: () => void;
  onSave: (patch: Partial<ScheduleSettings>) => Promise<void>;
}) {
  const [projectStartIso, setProjectStartIso] = useState(settings.projectStartIso);
  const [targetCompletionIso, setTargetCompletionIso] = useState(settings.targetCompletionIso ?? "");
  const [calendar, setCalendar] = useState<CalendarType>(settings.calendar);
  const [workingDays, setWorkingDays] = useState<number[]>(settings.workingDays);
  const [siteLabel, setSiteLabel] = useState(settings.siteLabel ?? "");
  const [siteLat, setSiteLat] = useState(settings.siteLat != null ? String(settings.siteLat) : "");
  const [siteLon, setSiteLon] = useState(settings.siteLon != null ? String(settings.siteLon) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleDay(d: number) {
    setWorkingDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  }

  function handleCalendarChange(next: CalendarType) {
    setCalendar(next);
    setWorkingDays(DEFAULT_WORKING_DAYS[next]);
  }

  async function handleSave() {
    if (!projectStartIso) {
      setError("Project start date is required.");
      return;
    }
    if (workingDays.length === 0) {
      setError("At least one working day is required.");
      return;
    }
    const lat = siteLat.trim() ? Number(siteLat) : null;
    const lon = siteLon.trim() ? Number(siteLon) : null;
    if (siteLat.trim() && (Number.isNaN(lat) || lat! < -90 || lat! > 90)) {
      setError("Site latitude must be a number between -90 and 90.");
      return;
    }
    if (siteLon.trim() && (Number.isNaN(lon) || lon! < -180 || lon! > 180)) {
      setError("Site longitude must be a number between -180 and 180.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        projectStartIso,
        targetCompletionIso: targetCompletionIso || null,
        calendar,
        workingDays,
        siteLat: lat,
        siteLon: lon,
        siteLabel: siteLabel.trim() || null,
      });
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-md border border-paper-border bg-paper-card px-3 py-2 text-[13px] placeholder:text-text-muted focus:border-accent/50 outline-none transition-colors";
  const labelClass = "font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1 block";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 py-8"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg border border-paper-border bg-paper-card shadow-xl flex flex-col max-h-full"
      >
        <div className="flex items-center justify-between border-b border-paper-border px-5 py-3.5 shrink-0">
          <h3 className="flex items-center gap-2 font-display font-semibold text-[13.5px] text-text-primary">
            <Settings className="h-4 w-4" strokeWidth={1.75} />
            Schedule settings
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Project start date</label>
              <input
                type="date"
                value={projectStartIso}
                onChange={(e) => setProjectStartIso(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Target completion (optional)</label>
              <input
                type="date"
                value={targetCompletionIso}
                onChange={(e) => setTargetCompletionIso(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Calendar</label>
            <select
              value={calendar}
              onChange={(e) => handleCalendarChange(e.target.value as CalendarType)}
              className={inputClass}
            >
              {CALENDARS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Working days</label>
            <div className="flex flex-wrap gap-1.5">
              {DAY_LABELS.map((label, d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => toggleDay(d)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-mono transition-colors ${
                    workingDays.includes(d)
                      ? "bg-ink text-white"
                      : "bg-paper text-text-muted border border-paper-border hover:border-accent/40"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-text-muted leading-snug">
              Activity durations are counted in working days under this calendar; non-working days are
              skipped when converting to real dates.
            </p>
          </div>

          <div>
            <label className={labelClass}>Project site location (optional)</label>
            <input
              value={siteLabel}
              onChange={(e) => setSiteLabel(e.target.value)}
              placeholder="e.g. Ashburn, VA"
              className={`${inputClass} mb-2`}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={siteLat}
                onChange={(e) => setSiteLat(e.target.value)}
                placeholder="Latitude"
                inputMode="decimal"
                className={inputClass}
              />
              <input
                value={siteLon}
                onChange={(e) => setSiteLon(e.target.value)}
                placeholder="Longitude"
                inputMode="decimal"
                className={inputClass}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-text-muted leading-snug">
              Powers a live weather forecast (Open-Meteo) for outdoor activities starting within the next
              ~16 days. Without it, weather risk falls back to the seasonal heuristic.
            </p>
          </div>

          {error && <p className="text-[12px] text-signal-red">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-paper-border px-5 py-3.5 shrink-0">
          <button
            onClick={onClose}
            className="rounded-md border border-paper-border px-3 py-2 text-[12.5px] font-medium text-text-primary hover:border-accent/40 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />}
            Save settings
          </button>
        </div>
      </div>
    </div>
  );
}
