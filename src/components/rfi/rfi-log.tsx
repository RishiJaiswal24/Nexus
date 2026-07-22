"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { RfiRecord } from "@/lib/rfi-data";

const statusStyle: Record<RfiRecord["status"], string> = {
  Open: "bg-accent-soft text-accent",
  Overdue: "bg-signal-red-soft text-signal-red",
  Answered: "bg-signal-green-soft text-signal-green",
  Closed: "bg-paper text-text-muted",
};

export default function RfiLog({
  records,
  selectedId,
  onSelect,
}: {
  records: RfiRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = records.filter((r) =>
    `${r.id} ${r.title} ${r.discipline}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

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
            placeholder="Search RFIs by ID, title, discipline..."
            className="w-full rounded-md border border-paper-border bg-paper-card pl-9 pr-3 py-2 text-[13px] placeholder:text-text-muted focus:bg-white transition-colors"
          />
        </div>
      </div>

      <div className="px-6 pb-6">
        <div className="rounded-lg border border-paper-border bg-paper-card overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-paper-border text-[11px] font-mono uppercase tracking-wide text-text-muted">
                <th className="px-4 py-2.5 font-medium">ID</th>
                <th className="px-4 py-2.5 font-medium">Title</th>
                <th className="px-4 py-2.5 font-medium hidden md:table-cell">
                  Discipline
                </th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium hidden sm:table-cell">
                  Days open
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => onSelect(r.id)}
                  className={`border-b border-paper-border last:border-0 cursor-pointer transition-colors ${
                    selectedId === r.id ? "bg-accent-soft/50" : "hover:bg-paper"
                  }`}
                >
                  <td className="px-4 py-3 font-mono text-[12px] text-text-muted whitespace-nowrap">
                    {r.id}
                  </td>
                  <td className="px-4 py-3 text-[13px] text-text-primary">
                    {r.title}
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-text-muted hidden md:table-cell whitespace-nowrap">
                    {r.discipline}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${statusStyle[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-text-muted hidden sm:table-cell tabular-nums">
                    {r.daysOpen}d
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[13px] text-text-muted">
                    No RFIs match &ldquo;{query}&rdquo;.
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
