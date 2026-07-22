"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Search, FileStack, Loader2, Sparkles } from "lucide-react";
import { seedKbDocuments, KbDocument } from "@/lib/ingestion-data";
import { getDocumentsByProject } from "@/lib/ingestion/db";
import { retrieveHybrid } from "@/lib/vector-search";
import type { RetrievalResult } from "@/lib/rfi-engine";
import { docTypeIcon, docTypeColor } from "@/lib/doc-type-style";
import EmptyState from "@/components/empty-state";

const exampleQueries = [
  "Show all UPS specifications",
  "Which vendor submitted Rev 3",
  "Documents mentioning chilled water",
  "Specifications for the transformer",
];

interface DocGroup {
  doc: KbDocument;
  bestScore: number;
  matches: RetrievalResult[];
}

export default function KnowledgeBasePage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [documents, setDocuments] = useState<KbDocument[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<RetrievalResult[]>([]);
  const [usedVectorSearch, setUsedVectorSearch] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const docs = await getDocumentsByProject(projectId);
        if (!cancelled) setDocuments(docs.length > 0 ? docs : seedKbDocuments);
      } catch {
        if (!cancelled) setDocuments(seedKbDocuments);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  async function runSearch(q: string) {
    if (!q.trim() || searching) return;
    setQuery(q);
    setSearching(true);
    setHasSearched(true);
    try {
      const { results: r, meta } = await retrieveHybrid(q, documents, 12);
      setResults(r);
      setUsedVectorSearch(meta.usedVectorSearch);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  const groups: DocGroup[] = useMemo(() => {
    const byDoc = new Map<string, DocGroup>();
    for (const r of results) {
      const doc = documents.find((d) => d.id === r.entry.docId);
      if (!doc) continue;
      const existing = byDoc.get(doc.id);
      if (existing) {
        existing.matches.push(r);
        existing.bestScore = Math.max(existing.bestScore, r.score);
      } else {
        byDoc.set(doc.id, { doc, bestScore: r.score, matches: [r] });
      }
    }
    return [...byDoc.values()].sort((a, b) => b.bestScore - a.bestScore);
  }, [results, documents]);

  return (
    <div className="flex flex-col">
      <div className="border-b border-paper-border bg-paper-card px-6 pt-4">
        <Link
          href={`/projects/${projectId}`}
          className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-accent transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
          Project Overview
        </Link>
        <div className="mt-2 pb-4">
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Knowledge Base</p>
          <h1 className="font-display font-semibold text-[20px] text-text-primary tracking-tight leading-snug">
            Search Every Project Document
          </h1>
          <p className="mt-1 text-[12.5px] text-text-muted max-w-2xl">
            Specs, drawings, submittals, POs, inspection reports — one search across all of it, ranked by
            relevance. Results point at documents, not chat turns.
          </p>
        </div>
      </div>

      <div className="px-6 py-5 max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" strokeWidth={1.75} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Show all UPS specifications…"
              className="w-full rounded-md border border-paper-border bg-white pl-9 pr-3 py-2.5 text-[13.5px] focus:border-accent/50 outline-none transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="rounded-md bg-accent px-4 py-2.5 text-[13px] font-medium text-white hover:bg-accent/90 transition-colors disabled:opacity-50"
          >
            {searching ? "Searching…" : "Search"}
          </button>
        </form>

        {!hasSearched && (
          <div className="mt-4 flex flex-wrap gap-2">
            {exampleQueries.map((q) => (
              <button
                key={q}
                onClick={() => runSearch(q)}
                className="rounded-full border border-paper-border px-3 py-1.5 text-[12px] text-text-muted hover:border-accent/40 hover:text-accent transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {!loaded ? (
          <p className="mt-8 text-[13px] text-text-muted flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            Loading document repository…
          </p>
        ) : documents.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={FileStack}
              title="No documents in the repository yet"
              description="Upload documents in the Documents module first — this search runs over the project's Document Repository."
              action={{ label: "Go to Documents", onClick: () => (window.location.href = `/projects/${projectId}/ingestion`) }}
            />
          </div>
        ) : searching ? (
          <p className="mt-8 text-[13px] text-text-muted flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            Searching {documents.length} documents…
          </p>
        ) : hasSearched && groups.length === 0 ? (
          <p className="mt-8 text-[13px] text-text-muted">No matching documents found for &ldquo;{query}&rdquo;.</p>
        ) : hasSearched ? (
          <div className="mt-6">
            <div className="flex items-center gap-1.5 mb-3 text-[11.5px] text-text-muted">
              {usedVectorSearch && <Sparkles className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />}
              {groups.length} document{groups.length === 1 ? "" : "s"} matched
              {usedVectorSearch ? " · semantic search" : " · keyword search"}
            </div>
            <div className="space-y-3">
              {groups.map((g) => (
                <DocResultCard key={g.doc.id} group={g} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DocResultCard({ group }: { group: DocGroup }) {
  const { doc, matches } = group;
  const Icon = docTypeIcon[doc.type];
  return (
    <div className="rounded-lg border border-paper-border bg-paper-card p-4">
      <div className="flex items-start gap-3">
        <span className={`h-8 w-8 rounded-md flex items-center justify-center shrink-0 ${docTypeColor[doc.type]}`}>
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display font-semibold text-[13.5px] text-text-primary truncate">{doc.name}</p>
            <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide text-text-muted bg-paper-border/50">
              {doc.classification}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-text-muted">
            {doc.metadata["Revision"] && <span>Rev {doc.metadata["Revision"]}</span>}
            {doc.metadata["Discipline"] && <span>{doc.metadata["Discipline"]}</span>}
            {doc.metadata["Vendor"] && <span>{doc.metadata["Vendor"]}</span>}
            <span>{doc.uploadedAt}</span>
          </div>
          <div className="mt-2 space-y-1.5">
            {matches.slice(0, 2).map((m) => (
              <p key={m.entry.id} className="text-[12px] text-text-primary leading-relaxed bg-paper rounded px-2.5 py-1.5">
                <span className="font-mono text-[10.5px] text-text-muted mr-1.5">p.{m.entry.page}</span>
                {m.entry.snippet}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
