"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Building2, MapPin, ArrowUpRight, FolderKanban, Sparkles } from "lucide-react";
import type { Project } from "@/lib/project-data";
import EmptyState from "@/components/empty-state";

// Org-level landing page. This used to assume a single project existed and
// rendered that project's module grid directly — now it's a portfolio
// rollup, and every module lives one level down inside a project's own
// workspace at /projects/[projectId].
export default function OrgDashboardPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((data) => Array.isArray(data.records) && setProjects(data.records))
      .finally(() => setLoaded(true));
  }, []);

  const activeCount = projects.filter((p) => p.status === "Active" || p.status === "Commissioning").length;

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 space-y-8">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Portfolio Dashboard</p>
        <h1 className="mt-1.5 font-display font-semibold text-[26px] text-text-primary tracking-tight">
          Every project, one intelligence layer
        </h1>
        <p className="mt-2 max-w-2xl text-[14px] text-text-muted leading-relaxed">
          Documents, compliance, schedule, supply chain, commissioning, and RFIs all live inside a project
          workspace. Open a project below, or start a new one.
        </p>
      </div>

      {loaded && (
        <div className="flex items-center gap-2 text-[12.5px] text-text-muted font-mono">
          <Sparkles className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
          {projects.length} project{projects.length === 1 ? "" : "s"} &middot; {activeCount} active
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-semibold text-[15px] text-text-primary">Projects</h2>
          <Link
            href="/projects/new"
            className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-accent/90 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            New Project
          </Link>
        </div>

        {loaded && projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            description="Create your first project to start uploading documents and running compliance, schedule, supply chain, commissioning, and RFI intelligence against it."
            action={{ label: "Create a project", onClick: () => (window.location.href = "/projects/new") }}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p) => (
              <Link
                key={p.id}
                href={`/projects/${p.id}`}
                className="group flex flex-col rounded-lg border border-paper-border bg-paper-card p-4 hover:border-accent/40 hover:shadow-sm transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted">{p.code}</p>
                    <h3 className="font-display font-semibold text-[14.5px] text-text-primary truncate">{p.name}</h3>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-text-muted group-hover:text-accent transition-colors shrink-0" strokeWidth={1.75} />
                </div>
                <div className="mt-2.5 space-y-1 text-[12px] text-text-muted">
                  <p className="flex items-center gap-1.5 truncate">
                    <Building2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    {p.client}
                  </p>
                  {p.location && (
                    <p className="flex items-center gap-1.5 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      {p.location}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
