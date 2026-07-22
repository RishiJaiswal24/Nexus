"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { RiskAssessment } from "@/lib/schedule-engine";
import { riskLevelStyle, categoryDotColor } from "@/lib/schedule-style";

export default function ActivityTable({
  risks,
  selectedId,
  onSelect,
}: {
  risks: RiskAssessment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = risks.filter((r) =>
    `${r.activity.id} ${r.activity.name} ${r.activity.discipline}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  // An activity with no predecessors starts on day one of the project.
  // That's correct for genuinely first/parallel activities, but it's also
  // exactly what an accidentally-unlinked dependency looks like — so it's
  // flagged whenever at least one other activity in the schedule *does*
  // have a predecessor, which is the signal that this schedule is meant to
  // be sequenced rather than a flat list of parallel day-one tasks.
  const someActivityIsSequenced = risks.some((r) => r.activity.predecessors.length > 0);

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="px-6 pt-5 pb-3">
        <div className="relative max-w-sm">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted"
            strokeWidth={1.75}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search activities by ID, name, discipline..."
            className="w-full rounded-md border border-paper-border bg-paper-card pl-9 pr-3 py-2 text-[13px] placeholder:text-text-muted focus:bg-white transition-colors"
          />
        </div>
      </div>

      <div className="px-6 pb-6">
        <div className="rounded-lg border border-paper-border bg-paper-card overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-paper-border text-[11px] font-mono uppercase tracking-wide text-text-muted">
                <th className="px-4 py-2.5 font-medium">Activity</th>
                <th className="px-4 py-2.5 font-medium hidden md:table-cell">Window</th>
                <th className="px-4 py-2.5 font-medium hidden sm:table-cell">Float</th>
                <th className="px-4 py-2.5 font-medium hidden lg:table-cell">Delay prob.</th>
                <th className="px-4 py-2.5 font-medium">Risk</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr
                  key={r.activity.id}
                  onClick={() => onSelect(r.activity.id)}
                  className={`border-b border-paper-border last:border-0 cursor-pointer transition-colors ${
                    selectedId === r.activity.id ? "bg-accent-soft/50" : "hover:bg-paper"
                  }`}
                >
                  <td className="px-4 py-3 max-w-md">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${categoryDotColor[r.activity.category] ?? "bg-text-muted"}`}
                      />
                      <span className="font-mono text-[11px] text-text-muted">{r.activity.id}</span>
                      {r.activity.isCritical && r.activity.percentComplete < 100 && (
                        <span className="rounded-full bg-signal-red-soft px-1.5 py-0.5 text-[9.5px] font-mono uppercase tracking-wide text-signal-red">
                          Critical path
                        </span>
                      )}
                      {someActivityIsSequenced && r.activity.predecessors.length === 0 && (
                        <span
                          title="This activity has no predecessors and starts on project day one. If it should follow another activity, edit it to add a dependency."
                          className="rounded-full bg-paper px-1.5 py-0.5 text-[9.5px] font-mono uppercase tracking-wide text-text-muted border border-paper-border"
                        >
                          Day 1 &middot; no deps
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[13px] text-text-primary leading-snug">{r.activity.name}</p>
                    <p className="text-[11px] text-text-muted">{r.activity.discipline}</p>
                  </td>
                  <td className="px-4 py-3 text-[12px] text-text-muted hidden md:table-cell whitespace-nowrap">
                    {r.activity.startDate} &rarr; {r.activity.finishDate}
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-text-muted hidden sm:table-cell tabular-nums">
                    {r.activity.totalFloat}d
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-text-muted hidden lg:table-cell tabular-nums">
                    {r.activity.percentComplete < 100 ? `${r.delayProbability}%` : "\u2014"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${riskLevelStyle[r.riskLevel]}`}
                    >
                      {r.riskLevel}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[13px] text-text-muted">
                    No activities match &ldquo;{query}&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
