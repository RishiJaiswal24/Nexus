"use client";

import { useState } from "react";
import { X, Loader2, Plus, Save } from "lucide-react";
import { ActivityCategory, ScheduleActivity } from "@/lib/schedule-data";
import { KbDocument } from "@/lib/ingestion-data";
import { CreateActivityInput, UpdateActivityInput } from "@/lib/server/schedule-store";

const CATEGORIES: ActivityCategory[] = [
  "Design",
  "Procurement",
  "Construction",
  "Testing",
  "Commissioning",
];

export default function AddActivityModal({
  activity,
  existingActivities,
  documents,
  onClose,
  onCreate,
  onUpdate,
}: {
  /** When present, the modal edits this activity instead of creating a new one. */
  activity?: ScheduleActivity;
  existingActivities: ScheduleActivity[];
  documents: KbDocument[];
  onClose: () => void;
  onCreate?: (input: CreateActivityInput) => Promise<void>;
  onUpdate?: (id: string, patch: UpdateActivityInput) => Promise<void>;
}) {
  const isEdit = !!activity;
  const [name, setName] = useState(activity?.name ?? "");
  const [discipline, setDiscipline] = useState(activity?.discipline ?? "");
  const [category, setCategory] = useState<ActivityCategory>(activity?.category ?? "Construction");
  const [durationDays, setDurationDays] = useState(activity?.durationDays ?? 10);
  const [trade, setTrade] = useState(activity?.trade ?? "");
  const initiallyNoDeps = isEdit && (activity?.predecessors.length ?? 0) === 0;
  const [predecessors, setPredecessors] = useState<string[]>(activity?.predecessors ?? []);
  const [predecessorsTouched, setPredecessorsTouched] = useState(false);
  const [confirmNoDeps, setConfirmNoDeps] = useState(false);
  const [percentComplete, setPercentComplete] = useState(activity?.percentComplete ?? 0);
  const [outdoor, setOutdoor] = useState(activity?.outdoor ?? false);
  const [linkedDocId, setLinkedDocId] = useState(activity?.linkedDocId ?? "");
  const [notes, setNotes] = useState(activity?.notes ?? "");
  const [actualStartIso, setActualStartIso] = useState(activity?.actualStartIso ?? "");
  const [actualFinishIso, setActualFinishIso] = useState(activity?.actualFinishIso ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A dependency graph is only meaningful to build against activities other
  // than yourself — offering an activity as its own predecessor would be a
  // guaranteed circular-dependency error.
  const predecessorChoices = existingActivities.filter((a) => a.id !== activity?.id);

  function togglePredecessor(id: string) {
    setPredecessorsTouched(true);
    setPredecessors((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  }

  // A zero-predecessor activity needs an explicit confirmation only when
  // that's a new/changed state in this session — editing unrelated fields
  // on an activity that was already, intentionally, independent shouldn't
  // force re-confirming it every time.
  const needsNoDepsConfirmation =
    predecessorChoices.length > 0 && predecessors.length === 0 && (!initiallyNoDeps || predecessorsTouched);

  async function handleSubmit() {
    if (!name.trim() || !discipline.trim() || !trade.trim()) {
      setError("Name, discipline, and trade are required.");
      return;
    }
    if (needsNoDepsConfirmation && !confirmNoDeps) {
      setError(
        "Confirm below that this activity really has no predecessors, or select one — otherwise it will start on day one alongside everything else."
      );
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        discipline: discipline.trim(),
        category,
        durationDays,
        predecessors,
        percentComplete,
        outdoor,
        trade: trade.trim(),
        linkedDocId: linkedDocId || undefined,
        notes: notes.trim() || undefined,
        actualStartIso: actualStartIso || undefined,
        actualFinishIso: actualFinishIso || undefined,
      };
      if (isEdit && activity && onUpdate) {
        await onUpdate(activity.id, payload);
      } else if (onCreate) {
        await onCreate(payload);
      }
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
        className="w-full max-w-lg rounded-lg border border-paper-border bg-paper-card shadow-xl flex flex-col max-h-full"
      >
        <div className="flex items-center justify-between border-b border-paper-border px-5 py-3.5 shrink-0">
          <h3 className="font-display font-semibold text-[13.5px] text-text-primary">
            {isEdit ? `Edit ${activity!.id} \u2014 ${activity!.name}` : "Add schedule activity"}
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
          <div>
            <label className={labelClass}>Activity name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Install switchgear enclosure"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Discipline</label>
              <input
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value)}
                placeholder="Electrical"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Trade / crew</label>
              <input
                value={trade}
                onChange={(e) => setTrade(e.target.value)}
                placeholder="Electrical crew"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ActivityCategory)}
                className={inputClass}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Duration (days)</label>
              <input
                type="number"
                min={1}
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className={labelClass}>% complete</label>
              <input
                type="number"
                min={0}
                max={100}
                value={percentComplete}
                onChange={(e) => setPercentComplete(Number(e.target.value))}
                className={inputClass}
              />
            </div>
            <label className="flex items-center gap-2 pb-2 text-[12.5px] text-text-primary">
              <input
                type="checkbox"
                checked={outdoor}
                onChange={(e) => setOutdoor(e.target.checked)}
                className="accent-accent"
              />
              Outdoor / weather-exposed work
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Actual start (optional)</label>
              <input
                type="date"
                value={actualStartIso}
                onChange={(e) => setActualStartIso(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Actual finish (optional)</label>
              <input
                type="date"
                value={actualFinishIso}
                onChange={(e) => setActualFinishIso(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {predecessorChoices.length > 0 ? (
            <div>
              <label className={labelClass}>Predecessors (finish-to-start)</label>
              <p className="mb-1.5 text-[11.5px] text-text-muted leading-snug">
                This activity can&rsquo;t start until every selected activity finishes.
              </p>
              <div className="flex flex-wrap gap-1.5 rounded-md border border-paper-border bg-paper p-2 max-h-40 overflow-y-auto">
                {predecessorChoices.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    onClick={() => togglePredecessor(a.id)}
                    title={a.name}
                    className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                      predecessors.includes(a.id)
                        ? "bg-ink text-white"
                        : "bg-paper-card text-text-muted border border-paper-border hover:border-accent/40"
                    }`}
                  >
                    <span className="font-mono">{a.id}</span>
                    <span className="mx-1 opacity-60">&middot;</span>
                    {a.name}
                  </button>
                ))}
              </div>

              {needsNoDepsConfirmation && (
                <div className="mt-2 rounded-md border border-signal-amber/40 bg-signal-amber-soft px-3 py-2.5">
                  <p className="text-[12px] font-medium text-signal-amber">
                    No predecessor selected \u2014 this activity will start on day one of the
                    project, in parallel with everything else that has no dependencies.
                  </p>
                  <label className="mt-1.5 flex items-start gap-2 text-[11.5px] text-text-primary leading-snug cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmNoDeps}
                      onChange={(e) => setConfirmNoDeps(e.target.checked)}
                      className="mt-0.5 accent-accent"
                    />
                    Yes, this is correct \u2014 this activity genuinely has no predecessors.
                  </label>
                </div>
              )}
            </div>
          ) : (
            !isEdit && (
              <p className="text-[11.5px] text-text-muted leading-snug">
                This will be your first activity, so there&rsquo;s nothing yet to depend on. Add
                more activities and you&rsquo;ll be able to chain them here (e.g. &ldquo;UPS
                Installation&rdquo; depending on &ldquo;UPS Procurement&rdquo;).
              </p>
            )
          )}

          {documents.length > 0 && (
            <div>
              <label className={labelClass}>Linked document (optional)</label>
              <select
                value={linkedDocId}
                onChange={(e) => setLinkedDocId(e.target.value)}
                className={inputClass}
              >
                <option value="">None</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className={labelClass}>Notes (optional)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className={inputClass}
            />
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
            onClick={handleSubmit}
            disabled={saving || (needsNoDepsConfirmation && !confirmNoDeps)}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : isEdit ? (
              <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {isEdit ? "Save changes" : "Add activity"}
          </button>
        </div>
      </div>
    </div>
  );
}
