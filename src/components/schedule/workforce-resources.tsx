"use client";

import { useState } from "react";
import { Plus, Trash2, Loader2, Users } from "lucide-react";
import { WorkforceResource } from "@/lib/schedule-data";

const SHIFTS: WorkforceResource["shift"][] = ["Day", "Swing", "Night"];

export default function WorkforceResources({
  resources,
  onCreate,
  onUpdate,
  onDelete,
}: {
  resources: WorkforceResource[];
  onCreate: (input: Omit<WorkforceResource, "id">) => Promise<void>;
  onUpdate: (id: string, patch: Partial<WorkforceResource>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [trade, setTrade] = useState("");
  const [availableCrews, setAvailableCrews] = useState(1);
  const [shift, setShift] = useState<WorkforceResource["shift"]>("Day");
  const [availabilityDateIso, setAvailabilityDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [currentAllocation, setCurrentAllocation] = useState(0);
  const [saving, setSaving] = useState(false);

  async function handleAdd() {
    if (!trade.trim()) return;
    setSaving(true);
    try {
      await onCreate({ trade: trade.trim(), availableCrews, shift, availabilityDateIso, currentAllocation });
      setTrade("");
      setAvailableCrews(1);
      setCurrentAllocation(0);
      setAdding(false);
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "rounded-md border border-paper-border bg-paper-card px-2 py-1.5 text-[12.5px] outline-none focus:border-accent/50";

  return (
    <div className="rounded-lg border border-paper-border bg-paper-card">
      <div className="flex items-center justify-between border-b border-paper-border px-4 py-3">
        <h3 className="flex items-center gap-2 font-display font-semibold text-[13px] text-text-primary">
          <Users className="h-4 w-4" strokeWidth={1.75} />
          Workforce availability
        </h3>
        <button
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md border border-paper-border px-2.5 py-1.5 text-[12px] font-medium text-text-primary hover:border-accent/40 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
          Add trade
        </button>
      </div>

      {adding && (
        <div className="flex flex-wrap items-end gap-2 border-b border-paper-border bg-paper px-4 py-3">
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-mono uppercase text-text-muted">Trade</label>
            <input value={trade} onChange={(e) => setTrade(e.target.value)} placeholder="e.g. Electrical crew" className={inputClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-mono uppercase text-text-muted">Crews</label>
            <input
              type="number"
              min={0}
              value={availableCrews}
              onChange={(e) => setAvailableCrews(Number(e.target.value))}
              className={`${inputClass} w-20`}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-mono uppercase text-text-muted">Shift</label>
            <select value={shift} onChange={(e) => setShift(e.target.value as WorkforceResource["shift"])} className={inputClass}>
              {SHIFTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-mono uppercase text-text-muted">Available from</label>
            <input
              type="date"
              value={availabilityDateIso}
              onChange={(e) => setAvailabilityDateIso(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-mono uppercase text-text-muted">Already allocated</label>
            <input
              type="number"
              min={0}
              value={currentAllocation}
              onChange={(e) => setCurrentAllocation(Number(e.target.value))}
              className={`${inputClass} w-24`}
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={saving || !trade.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-1.5 text-[12px] font-medium hover:bg-ink/90 transition-colors disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />}
            Save
          </button>
        </div>
      )}

      {resources.length === 0 ? (
        <p className="px-4 py-6 text-center text-[12.5px] text-text-muted">
          No workforce resources yet. Add each trade&apos;s available crews so contention checks reflect real
          capacity instead of a default assumption.
        </p>
      ) : (
        <table className="w-full text-[12.5px]">
          <thead>
            <tr className="text-left text-[10.5px] font-mono uppercase tracking-wide text-text-muted border-b border-paper-border">
              <th className="px-4 py-2 font-medium">Trade</th>
              <th className="px-2 py-2 font-medium">Crews</th>
              <th className="px-2 py-2 font-medium">Shift</th>
              <th className="px-2 py-2 font-medium">Available from</th>
              <th className="px-2 py-2 font-medium">Allocated elsewhere</th>
              <th className="px-2 py-2 font-medium">Net capacity</th>
              <th className="px-2 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {resources.map((r) => (
              <tr key={r.id} className="border-b border-paper-border last:border-0">
                <td className="px-4 py-2 text-text-primary">{r.trade}</td>
                <td className="px-2 py-2">
                  <input
                    type="number"
                    min={0}
                    value={r.availableCrews}
                    onChange={(e) => onUpdate(r.id, { availableCrews: Number(e.target.value) })}
                    className={`${inputClass} w-16`}
                  />
                </td>
                <td className="px-2 py-2">
                  <select
                    value={r.shift}
                    onChange={(e) => onUpdate(r.id, { shift: e.target.value as WorkforceResource["shift"] })}
                    className={inputClass}
                  >
                    {SHIFTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2 py-2 text-text-muted">{r.availabilityDateIso}</td>
                <td className="px-2 py-2">
                  <input
                    type="number"
                    min={0}
                    value={r.currentAllocation}
                    onChange={(e) => onUpdate(r.id, { currentAllocation: Number(e.target.value) })}
                    className={`${inputClass} w-16`}
                  />
                </td>
                <td className="px-2 py-2 font-mono text-text-primary">
                  {Math.max(0, r.availableCrews - r.currentAllocation)}
                </td>
                <td className="px-2 py-2 text-right">
                  <button
                    onClick={() => onDelete(r.id)}
                    aria-label={`Remove ${r.trade}`}
                    className="h-6 w-6 inline-flex items-center justify-center rounded text-text-muted hover:bg-signal-red-soft hover:text-signal-red transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
