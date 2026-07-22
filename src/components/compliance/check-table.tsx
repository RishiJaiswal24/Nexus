"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { ComplianceCheck, ComplianceStatus, Severity } from "@/lib/compliance-data";
import { statusStyle, severityStyle } from "@/lib/compliance-style";

const STATUS_OPTIONS: (ComplianceStatus | "All")[] = ["All", "Compliant", "Deviation", "Needs Review", "Not Demonstrated"];
const SEVERITY_OPTIONS: (Severity | "All")[] = ["All", "Critical", "Major", "Minor", "Info"];

export default function CheckTable({
  checks,
  selectedId,
  onSelect,
}: {
  checks: ComplianceCheck[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ComplianceStatus | "All">("All");
  const [severityFilter, setSeverityFilter] = useState<Severity | "All">("All");
  const [disciplineFilter, setDisciplineFilter] = useState<string>("All");

  const disciplines = useMemo(
    () => ["All", ...Array.from(new Set(checks.map((c) => c.discipline))).sort()],
    [checks]
  );

  const filtered = checks.filter((c) => {
    if (statusFilter !== "All" && c.status !== statusFilter) return false;
    if (severityFilter !== "All" && c.severity !== severityFilter) return false;
    if (disciplineFilter !== "All" && c.discipline !== disciplineFilter) return false;
    return `${c.parameterLabel} ${c.requirementText} ${c.discipline} ${c.target?.title ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase());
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
            placeholder="Search requirements, discipline, document..."
            className="w-full rounded-md border border-paper-border bg-paper-card pl-9 pr-3 py-2 text-[13px] placeholder:text-text-muted focus:bg-white transition-colors"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as ComplianceStatus | "All")}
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
      </div>

      <div className="px-6 pb-6">
        <div className="rounded-lg border border-paper-border bg-paper-card overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-paper-border text-[11px] font-mono uppercase tracking-wide text-text-muted">
                <th className="px-4 py-2.5 font-medium">Requirement</th>
                <th className="px-4 py-2.5 font-medium hidden md:table-cell">Discipline</th>
                <th className="px-4 py-2.5 font-medium hidden lg:table-cell">Checked against</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium hidden sm:table-cell">Severity</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => onSelect(c.id)}
                  className={`border-b border-paper-border last:border-0 cursor-pointer transition-colors ${
                    selectedId === c.id ? "bg-accent-soft/50" : "hover:bg-paper"
                  }`}
                >
                  <td className="px-4 py-3 text-[13px] text-text-primary max-w-md">
                    <span className="font-medium">{c.parameterLabel}</span>
                    <span className="block text-[12px] text-text-muted line-clamp-1 mt-0.5">{c.requirementText}</span>
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-text-muted hidden md:table-cell whitespace-nowrap">
                    {c.discipline}
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-text-muted hidden lg:table-cell whitespace-nowrap">
                    {c.target ? c.target.kind : "No match"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${statusStyle[c.status]}`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${severityStyle[c.severity]}`}
                    >
                      {c.severity}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[13px] text-text-muted">
                    {checks.length === 0
                      ? "No requirements found. Upload a Specification plus a PO / Shop Drawing / Submittal through Module 1 to run a scan."
                      : "No checks match the current filters."}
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
