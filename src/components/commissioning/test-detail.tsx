"use client";

import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { CommissioningTestItem, CommissioningTestStatus } from "@/lib/commissioning-data";
import { commissioningStatusStyle } from "@/lib/commissioning-style";

export default function TestDetail({
  item,
  equipmentName,
  onStatusChange,
}: {
  item: CommissioningTestItem | null;
  equipmentName?: string;
  onStatusChange: (id: string, status: CommissioningTestStatus, meta: { testedBy?: string; notes?: string }) => void;
}) {
  if (!item) {
    return (
      <div className="flex-1 flex items-center justify-center text-text-muted text-[13px] min-h-[420px]">
        <div className="flex flex-col items-center gap-2">
          <ClipboardCheck className="h-6 w-6" strokeWidth={1.5} />
          Select a test item to record a result
        </div>
      </div>
    );
  }

  // Keyed on item.id so local draft state (testedBy/notes) resets cleanly
  // whenever the selected test item changes, without a useEffect sync.
  return <TestDetailForm key={item.id} item={item} equipmentName={equipmentName} onStatusChange={onStatusChange} />;
}

function TestDetailForm({
  item,
  equipmentName,
  onStatusChange,
}: {
  item: CommissioningTestItem;
  equipmentName?: string;
  onStatusChange: (id: string, status: CommissioningTestStatus, meta: { testedBy?: string; notes?: string }) => void;
}) {
  const [testedBy, setTestedBy] = useState(item.testedBy ?? "");
  const [notes, setNotes] = useState(item.notes ?? "");

  const canRetest = item.status === "Fail" || item.status === "Retest";

  return (
    <div className="flex-1 px-6 py-5">
      <p className="font-mono text-[10.5px] text-text-muted">{item.id}</p>
      <h2 className="font-display font-semibold text-[16.5px] text-text-primary mt-0.5">{item.title}</h2>
      <p className="text-[12.5px] text-text-muted mt-0.5">
        {item.category} · {item.standardRef}
      </p>
      {equipmentName && (
        <p className="mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-mono text-accent bg-accent-soft">
          {equipmentName}
        </p>
      )}

      <span
        className={`mt-3 inline-block rounded-full px-2.5 py-1 text-[11px] font-medium ${commissioningStatusStyle[item.status]}`}
      >
        {item.status}
        {item.retestCount > 0 ? ` · retested ${item.retestCount}x` : ""}
      </span>

      {item.blockedReason && (
        <div className="mt-3 rounded-md border border-signal-red/30 bg-signal-red-soft/50 px-3 py-2 text-[12px] text-signal-red">
          <span className="font-medium">Blocked (auto-flagged): </span>
          {item.blockedReason}
        </div>
      )}

      <div className="mt-5">
        <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">Description</p>
        <p className="text-[12.5px] text-text-primary leading-relaxed">{item.description}</p>
      </div>

      <div className="mt-4">
        <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">Acceptance criteria</p>
        <p className="text-[12.5px] text-text-primary leading-relaxed">{item.acceptanceCriteria}</p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div>
          <label className="font-mono text-[10px] uppercase tracking-wide text-text-muted block mb-1">
            Tested by
          </label>
          <input
            value={testedBy}
            onChange={(e) => setTestedBy(e.target.value)}
            placeholder="Name / role"
            className="w-full rounded-md border border-paper-border bg-paper px-2.5 py-1.5 text-[12.5px] outline-none focus:border-accent/50"
          />
        </div>
        <div>
          <label className="font-mono text-[10px] uppercase tracking-wide text-text-muted block mb-1">
            Last tested
          </label>
          <p className="px-2.5 py-1.5 text-[12.5px] text-text-primary">{item.testedDateIso ?? "\u2014"}</p>
        </div>
      </div>

      <div className="mt-3">
        <label className="font-mono text-[10px] uppercase tracking-wide text-text-muted block mb-1">Notes</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Field notes, measured values, punch-list references..."
          className="w-full rounded-md border border-paper-border bg-paper px-2.5 py-1.5 text-[12.5px] outline-none focus:border-accent/50 resize-none"
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={() => onStatusChange(item.id, "Pass", { testedBy, notes })}
          className="rounded-md bg-signal-green text-white px-3 py-2 text-[12.5px] font-medium hover:opacity-90 transition-opacity"
        >
          Mark Pass
        </button>
        <button
          onClick={() => onStatusChange(item.id, "Fail", { testedBy, notes })}
          className="rounded-md bg-signal-red text-white px-3 py-2 text-[12.5px] font-medium hover:opacity-90 transition-opacity"
        >
          Mark Fail
        </button>
        <button
          onClick={() => onStatusChange(item.id, "Retest", { testedBy, notes })}
          disabled={!canRetest}
          className="rounded-md bg-signal-amber text-white px-3 py-2 text-[12.5px] font-medium hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Send to Retest
        </button>
        <button
          onClick={() => onStatusChange(item.id, "Pending", { testedBy, notes })}
          className="rounded-md border border-paper-border px-3 py-2 text-[12.5px] font-medium text-text-primary hover:border-accent/40 transition-colors"
        >
          Reset to Pending
        </button>
      </div>
      {!canRetest && (
        <p className="mt-2 text-[11px] text-text-muted">
          Retest is only available once an item has been marked Fail.
        </p>
      )}
    </div>
  );
}
