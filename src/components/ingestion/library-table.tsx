"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { KbDocument, DocType } from "@/lib/ingestion-data";
import { docTypeIcon, docTypeColor } from "@/lib/doc-type-style";
import { formatRelativeUpload } from "@/lib/ingestion/format";
import { isObsolete } from "@/lib/revision";

const types: (DocType | "All")[] = ["All", "PDF", "Excel", "Word", "Image"];

export default function LibraryTable({
  documents,
  selectedId,
  onSelect,
}: {
  documents: KbDocument[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<DocType | "All">("All");

  const filtered = documents.filter((d) => {
    const matchesType = typeFilter === "All" || d.type === typeFilter;
    const haystack = [
      d.name,
      d.classification,
      Object.values(d.metadata).join(" "),
      d.extractedText?.slice(0, 4000) ?? "",
    ]
      .join(" ")
      .toLowerCase();
    const matchesQuery = query.trim() === "" || haystack.includes(query.toLowerCase());
    return matchesType && matchesQuery;
  });

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="px-6 pt-5 pb-3 flex flex-wrap items-center gap-3">
        <div className="relative max-w-sm flex-1 min-w-[220px]">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted"
            strokeWidth={1.75}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, classification, metadata, or content..."
            className="w-full rounded-md border border-paper-border bg-paper-card pl-9 pr-3 py-2 text-[13px] placeholder:text-text-muted focus:bg-white transition-colors"
          />
        </div>
        <div className="flex gap-1.5">
          {types.map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`px-2.5 py-1.5 rounded-md text-[12px] font-medium transition-colors ${
                typeFilter === t
                  ? "bg-ink text-white"
                  : "bg-paper-card border border-paper-border text-text-muted hover:text-text-primary"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="px-6 pb-6">
        <div className="rounded-lg border border-paper-border bg-paper-card overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-paper-border text-[11px] font-mono uppercase tracking-wide text-text-muted">
                <th className="px-4 py-2.5 font-medium">Document</th>
                <th className="px-4 py-2.5 font-medium hidden md:table-cell">
                  Classification
                </th>
                <th className="px-4 py-2.5 font-medium hidden sm:table-cell">
                  Chunks
                </th>
                <th className="px-4 py-2.5 font-medium">Indexed</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => {
                const Icon = docTypeIcon[d.type];
                return (
                  <tr
                    key={d.id}
                    onClick={() => onSelect(d.id)}
                    className={`border-b border-paper-border last:border-0 cursor-pointer transition-colors ${
                      selectedId === d.id ? "bg-accent-soft/50" : "hover:bg-paper"
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 ${docTypeColor[d.type]}`}>
                          <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </span>
                        <span className="text-[13px] text-text-primary truncate">
                          {d.name}
                        </span>
                        {isObsolete(documents, d) && (
                          <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide text-signal-amber bg-signal-amber-soft">
                            Superseded
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-text-muted hidden md:table-cell whitespace-nowrap">
                      {d.classification}
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-text-muted hidden sm:table-cell tabular-nums">
                      {d.chunkCount}
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-text-muted whitespace-nowrap">
                      {formatRelativeUpload(d.uploadedAtMs)}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[13px] text-text-muted">
                    {documents.length === 0
                      ? "No documents indexed yet. Switch to the Upload tab to add the first one."
                      : "No documents match your filters."}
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
