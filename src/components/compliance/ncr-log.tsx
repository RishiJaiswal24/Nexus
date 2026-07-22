"use client";

import { useMemo, useState } from "react";
import { Search, FileDown } from "lucide-react";
import { DeviationRecord, Severity } from "@/lib/compliance-data";
import { deviationStatusStyle, severityStyle } from "@/lib/compliance-style";

const STATUS_OPTIONS: (DeviationRecord["status"] | "All")[] = ["All", "Open", "Under Review", "Resolved", "Closed"];
const SEVERITY_OPTIONS: (Severity | "All")[] = ["All", "Critical", "Major", "Minor", "Info"];
const KIND_OPTIONS: (DeviationRecord["recordKind"] | "All")[] = ["All", "NCR", "Manual Review"];

export default function NcrLog({
  records,
  selectedId,
  onSelect,
  onExportAll,
}: {
  records: DeviationRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onExportAll?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<DeviationRecord["status"] | "All">("All");
  const [severityFilter, setSeverityFilter] = useState<Severity | "All">("All");
  const [disciplineFilter, setDisciplineFilter] = useState<string>("All");
  const [kindFilter, setKindFilter] = useState<DeviationRecord["recordKind"] | "All">("All");

  const disciplines = useMemo(
    () => ["All", ...Array.from(new Set(records.map((r) => r.discipline))).sort()],
    [records]
  );

  const filtered = records.filter((r) => {
    if (statusFilter !== "All" && r.status !== statusFilter) return false;
    if (severityFilter !== "All" && r.severity !== severityFilter) return false;
    if (disciplineFilter !== "All" && r.discipline !== disciplineFilter) return false;
    if (kindFilter !== "All" && r.recordKind !== kindFilter) return false;
    return `${r.id} ${r.title} ${r.discipline}`.toLowerCase().includes(query.toLowerCase());
  });

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="px-6 pt-5 pb-3 flex flex-wrap items-center gap-2">
        <div className="relative max-w-sm flex-1 min-w-[200px]">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted"
            strokeWidth={1.75}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search NCRs by ID, title, discipline..."
            className="w-full rounded-md border border-paper-border bg-paper-card pl-9 pr-3 py-2 text-[13px] placeholder:text-text-muted focus:bg-white transition-colors"
          />
        </div>
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as DeviationRecord["recordKind"] | "All")}
          className="rounded-md border border-paper-border bg-paper-card px-2.5 py-2 text-[12.5px] text-text-primary"
        >
          {KIND_OPTIONS.map((k) => (
            <option key={k} value={k}>
              {k === "All" ? "All types" : k}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as DeviationRecord["status"] | "All")}
          className="rounded-md border border-paper-border bg-paper-card px-2.5 py-2 text-[12.5px] text-text-primary"
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s === "All" ? "All statuses" : s}
            </option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as Severity | "All")}
          className="rounded-md border border-paper-border bg-paper-card px-2.5 py-2 text-[12.5px] text-text-primary"
        >
          {SEVERITY_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s === "All" ? "All severities" : s}
            </option>
          ))}
        </select>
        {disciplines.length > 2 && (
          <select
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value)}
            className="rounded-md border border-paper-border bg-paper-card px-2.5 py-2 text-[12.5px] text-text-primary"
          >
            {disciplines.map((d) => (
              <option key={d} value={d}>
                {d === "All" ? "All disciplines" : d}
              </option>
            ))}
          </select>
        )}
        {onExportAll && (
          <button
            onClick={onExportAll}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-md border border-paper-border bg-paper-card px-3 py-2 text-[12.5px] font-medium text-text-primary hover:border-accent/40 transition-colors ml-auto"
          >
            <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} />
            Export full report
          </button>
        )}
      </div>

      <div className="px-6 pb-6">
        <div className="rounded-lg border border-paper-border bg-paper-card overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-paper-border text-[11px] font-mono uppercase tracking-wide text-text-muted">
                <th className="px-4 py-2.5 font-medium">ID</th>
                <th className="px-4 py-2.5 font-medium hidden sm:table-cell">Type</th>
                <th className="px-4 py-2.5 font-medium">Title</th>
                <th className="px-4 py-2.5 font-medium hidden md:table-cell">Discipline</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium hidden sm:table-cell">Severity</th>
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
                  <td className="px-4 py-3 hidden sm:table-cell whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${
                        r.recordKind === "Manual Review"
                          ? "text-signal-amber bg-signal-amber-soft"
                          : "text-signal-red bg-signal-red-soft"
                      }`}
                    >
                      {r.recordKind}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[13px] text-text-primary">{r.title}</td>
                  <td className="px-4 py-3 text-[12.5px] text-text-muted hidden md:table-cell whitespace-nowrap">
                    {r.discipline}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${deviationStatusStyle[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${severityStyle[r.severity]}`}
                    >
                      {r.severity}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[13px] text-text-muted">
                    No NCRs match the current filters.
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
