"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { CommissioningTestItem, commissioningCategories } from "@/lib/commissioning-data";
import { commissioningStatusStyle } from "@/lib/commissioning-style";

export default function ChecklistTable({
  items,
  selectedId,
  onSelect,
}: {
  items: CommissioningTestItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = items.filter((i) =>
    `${i.title} ${i.category} ${i.standardRef} ${i.id}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="px-6 pt-5 pb-3">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" strokeWidth={1.75} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search test items, category, standard..."
            className="w-full rounded-md border border-paper-border bg-paper-card pl-9 pr-3 py-2 text-[13px] placeholder:text-text-muted focus:bg-white transition-colors"
          />
        </div>
      </div>

      <div className="px-6 pb-6">
        <div className="rounded-lg border border-paper-border bg-paper-card overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-paper-border text-[11px] font-mono uppercase tracking-wide text-text-muted">
                <th className="px-4 py-2.5 font-medium">Test item</th>
                <th className="px-4 py-2.5 font-medium hidden md:table-cell">Category</th>
                <th className="px-4 py-2.5 font-medium hidden lg:table-cell">Standard</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {commissioningCategories.map((cat) => {
                const catItems = filtered.filter((i) => i.category === cat);
                if (catItems.length === 0) return null;
                return catItems.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onSelect(item.id)}
                    className={`border-b border-paper-border last:border-0 cursor-pointer transition-colors ${
                      selectedId === item.id ? "bg-accent-soft/50" : "hover:bg-paper"
                    }`}
                  >
                    <td className="px-4 py-3 text-[13px] text-text-primary max-w-md">
                      <span className="font-mono text-[10.5px] text-text-muted mr-1.5">{item.id}</span>
                      {item.title}
                      {item.blockedReason && (
                        <span
                          title={item.blockedReason}
                          className="ml-2 inline-flex items-center rounded-full px-1.5 py-0.5 text-[9.5px] font-mono uppercase tracking-wide text-signal-red bg-signal-red-soft"
                        >
                          Blocked
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-text-muted hidden md:table-cell whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-text-muted hidden lg:table-cell whitespace-nowrap">
                      {item.standardRef}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${commissioningStatusStyle[item.status]}`}
                      >
                        {item.status}
                        {item.retestCount > 0 ? ` \u00d7${item.retestCount}` : ""}
                      </span>
                    </td>
                  </tr>
                ));
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[13px] text-text-muted">
                    {items.length === 0
                      ? "No commissioning test items on file yet."
                      : `No test items match \u201c${query}\u201d.`}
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
