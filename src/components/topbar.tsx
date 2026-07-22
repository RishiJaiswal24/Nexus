"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Search, ChevronDown, Bell, FileText, Loader2, Check, Plus } from "lucide-react";
import { seedKbDocuments } from "@/lib/ingestion-data";
import { getAllDocuments, seedIfEmpty } from "@/lib/ingestion/db";
import { tokenize, buildIndex, scoreEntry, IndexEntry } from "@/lib/rfi-engine";
import type { SearchResult } from "@/app/api/search/route";
import type { NotificationItem } from "@/app/api/notifications/route";
import type { Project } from "@/lib/project-data";

const docTypeHref: Record<string, string> = {
  NCR: "/modules/compliance",
  RFI: "/modules/rfi-intelligence",
  "Schedule Risk": "/modules/schedule-risk",
  "Schedule Activity": "/modules/schedule-risk",
  Shipment: "/modules/supply-chain",
};

export default function Topbar() {
  const router = useRouter();
  const pathname = usePathname();
  const activeProjectId = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  const isValidProjectRoute = activeProjectId && activeProjectId !== "new";

  const [projects, setProjects] = useState<Project[]>([]);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.records)) setProjects(data.records);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) setSwitcherOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const activeProject = projects.find((p) => p.id === activeProjectId);

  // When switching projects, try to stay on the same module (e.g. Compliance
  // -> Compliance) rather than bouncing the user back to Overview every time.
  function switchToProject(id: string) {
    setSwitcherOpen(false);
    const suffix = isValidProjectRoute ? pathname.replace(`/projects/${activeProjectId}`, "") : "";
    router.push(`/projects/${id}${suffix}`);
  }

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [docResults, setDocResults] = useState<IndexEntry[]>([]);
  const [serverResults, setServerResults] = useState<SearchResult[]>([]);
  const [docIndex, setDocIndex] = useState<IndexEntry[]>([]);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Build the client-side document/chunk index once (fetched from the
  // MongoDB-backed /api/documents; kept client-side for instant local
  // filtering as the user types, not because of a storage constraint).
  useEffect(() => {
    (async () => {
      try {
        const docs = await getAllDocuments();
        const list = docs.length > 0 ? docs : await seedIfEmpty(seedKbDocuments);
        setDocIndex(buildIndex(list));
      } catch {
        setDocIndex(buildIndex(seedKbDocuments));
      }
    })();
  }, []);

  // Poll notifications every 60s so the badge stays roughly current without
  // hammering the API.
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch("/api/notifications")
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled && Array.isArray(data.notifications)) setNotifications(data.notifications);
        })
        .catch(() => {});
    };
    load();
    const interval = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      const handle = setTimeout(() => {
        setDocResults([]);
        setServerResults([]);
      }, 0);
      return () => clearTimeout(handle);
    }
    setTimeout(() => setSearching(true), 0);
    const handle = setTimeout(() => {
      const qTokens = tokenize(query);
      const ranked = docIndex
        .map((entry) => ({ entry, score: scoreEntry(qTokens, entry) }))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 6)
        .map((r) => r.entry);
      setDocResults(ranked);

      fetch(`/api/search?q=${encodeURIComponent(trimmed)}`)
        .then((r) => r.json())
        .then((data) => setServerResults(Array.isArray(data.results) ? data.results : []))
        .catch(() => setServerResults([]))
        .finally(() => setSearching(false));
    }, 200);
    return () => clearTimeout(handle);
  }, [query, docIndex]);

  const hasResults = docResults.length > 0 || serverResults.length > 0;

  return (
    <header className="h-14 shrink-0 border-b border-paper-border bg-paper-card flex items-center justify-between px-5 gap-4 sticky top-0 z-30">
      <div ref={switcherRef} className="relative shrink-0">
        <button
          onClick={() => setSwitcherOpen((v) => !v)}
          className="flex items-center gap-2 text-sm font-medium text-text-primary hover:text-accent transition-colors max-w-[260px]"
        >
          <span className="font-display truncate">
            {isValidProjectRoute ? activeProject?.name ?? "Loading…" : "Select a project"}
          </span>
          <ChevronDown className="h-4 w-4 text-text-muted shrink-0" strokeWidth={1.75} />
        </button>
        {switcherOpen && (
          <div className="absolute left-0 top-full mt-1.5 w-72 rounded-lg border border-paper-border bg-white shadow-lg max-h-96 overflow-y-auto z-50">
            <p className="px-4 py-2 border-b border-paper-border font-mono text-[10.5px] uppercase tracking-wide text-text-muted">
              Switch project
            </p>
            {projects.length === 0 ? (
              <p className="px-4 py-4 text-[12.5px] text-text-muted">No projects yet.</p>
            ) : (
              projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => switchToProject(p.id)}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-paper transition-colors border-b border-paper-border last:border-0"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] text-text-primary truncate">{p.name}</span>
                    <span className="block text-[11px] text-text-muted truncate">
                      {p.code} &middot; {p.client}
                    </span>
                  </span>
                  {p.id === activeProjectId && <Check className="h-3.5 w-3.5 text-accent shrink-0" strokeWidth={2} />}
                </button>
              ))
            )}
            <Link
              href="/projects/new"
              onClick={() => setSwitcherOpen(false)}
              className="flex items-center gap-2 px-4 py-2.5 text-[12.5px] text-accent hover:bg-accent-soft transition-colors"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              New project
            </Link>
          </div>
        )}
      </div>

      <div ref={boxRef} className="flex-1 max-w-md relative hidden sm:block">
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted"
          strokeWidth={1.75}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search documents, RFIs, NCRs, shipments..."
          className="w-full rounded-md border border-paper-border bg-paper pl-9 pr-8 py-1.5 text-[13px] placeholder:text-text-muted focus:bg-white transition-colors"
        />
        {searching && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-text-muted" />
        )}

        {open && query.trim().length >= 2 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 rounded-lg border border-paper-border bg-white shadow-lg max-h-96 overflow-y-auto z-50">
            {!hasResults && !searching && (
              <p className="px-4 py-4 text-[13px] text-text-muted">No matches for &ldquo;{query}&rdquo;.</p>
            )}
            {docResults.length > 0 && (
              <div className="py-1.5">
                <p className="px-4 py-1 font-mono text-[10px] uppercase tracking-wide text-text-muted">
                  Documents
                </p>
                {docResults.map((r) => (
                  <Link
                    key={r.id}
                    href="/modules/ingestion"
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-2.5 px-4 py-2 hover:bg-paper transition-colors"
                  >
                    <FileText className="h-3.5 w-3.5 mt-0.5 text-text-muted shrink-0" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block text-[12.5px] text-text-primary truncate">{r.title}</span>
                      <span className="block text-[11.5px] text-text-muted truncate">
                        {r.page} &middot; {r.snippet}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
            {serverResults.length > 0 && (
              <div className="py-1.5 border-t border-paper-border">
                <p className="px-4 py-1 font-mono text-[10px] uppercase tracking-wide text-text-muted">
                  Project data
                </p>
                {serverResults.map((r) => (
                  <Link
                    key={`${r.type}-${r.id}`}
                    href={r.href ?? docTypeHref[r.type] ?? "/"}
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-2.5 px-4 py-2 hover:bg-paper transition-colors"
                  >
                    <span className="mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-mono uppercase tracking-wide text-accent bg-accent-soft">
                      {r.type}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[12.5px] text-text-primary truncate">{r.title}</span>
                      <span className="block text-[11.5px] text-text-muted truncate">{r.snippet}</span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div ref={notifRef} className="relative">
          <button
            aria-label="Notifications"
            onClick={() => setNotifOpen((v) => !v)}
            className="relative h-8 w-8 flex items-center justify-center rounded-md text-text-muted hover:bg-paper hover:text-text-primary transition-colors"
          >
            <Bell className="h-[17px] w-[17px]" strokeWidth={1.75} />
            {notifications.length > 0 && (
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-signal-red" />
            )}
          </button>
          {notifOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-80 rounded-lg border border-paper-border bg-white shadow-lg max-h-96 overflow-y-auto z-50">
              <p className="px-4 py-2.5 border-b border-paper-border font-mono text-[10.5px] uppercase tracking-wide text-text-muted">
                {notifications.length > 0
                  ? `${notifications.length} critical item${notifications.length === 1 ? "" : "s"}`
                  : "No critical items"}
              </p>
              {notifications.length === 0 ? (
                <p className="px-4 py-4 text-[12.5px] text-text-muted">
                  No critical deviations, schedule risks, or delayed shipments right now.
                </p>
              ) : (
                notifications.map((n) => (
                  <Link
                    key={`${n.kind}-${n.id}`}
                    href={n.href}
                    onClick={() => setNotifOpen(false)}
                    className="block px-4 py-2.5 hover:bg-paper transition-colors border-b border-paper-border last:border-0"
                  >
                    <span className="flex items-center gap-1.5 mb-0.5">
                      <span className="rounded px-1.5 py-0.5 text-[9.5px] font-mono uppercase tracking-wide text-signal-red bg-signal-red-soft">
                        {n.kind}
                      </span>
                    </span>
                    <span className="block text-[12.5px] text-text-primary truncate">{n.title}</span>
                    <span className="block text-[11.5px] text-text-muted truncate">{n.detail}</span>
                  </Link>
                ))
              )}
            </div>
          )}
        </div>
        <div className="h-8 w-8 rounded-full bg-accent-soft text-accent flex items-center justify-center text-[12px] font-display font-semibold">
          SC
        </div>
      </div>
    </header>
  );
}
