"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, MapPin, Building2, FolderKanban } from "lucide-react";
import type { Project } from "@/lib/project-data";
import EmptyState from "@/components/empty-state";

const statusStyles: Record<Project["status"], string> = {
  Planning: "text-text-muted bg-paper-border/60",
  Active: "text-signal-green bg-signal-green-soft",
  Commissioning: "text-accent bg-accent-soft",
  Closeout: "text-signal-amber bg-signal-amber-soft",
  Complete: "text-text-muted bg-paper-border/60",
};

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.records)) setProjects(data.records);
      })
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div className="p-6 max-w-5xl">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Portfolio</p>
          <h1 className="font-display font-semibold text-[22px] text-text-primary tracking-tight">
            Projects
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            Every module, document, and AI agent lives inside a project. Pick one to open its workspace.
          </p>
        </div>
        <Link
          href="/projects/new"
          className="flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-[13px] font-medium text-white hover:bg-accent/90 transition-colors"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          New Project
        </Link>
      </div>

      {loaded && projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create your first project to start uploading documents, running compliance checks, and tracking schedule, supply chain, and commissioning."
          action={{ label: "Create a project", onClick: () => (window.location.href = "/projects/new") }}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {projects.map((p) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className="rounded-lg border border-paper-border bg-paper-card p-4 hover:border-accent/50 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted">{p.code}</p>
                  <h2 className="font-display font-semibold text-[15px] text-text-primary truncate">{p.name}</h2>
                </div>
                <span className={`shrink-0 rounded px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${statusStyles[p.status]}`}>
                  {p.status}
                </span>
              </div>
              <div className="mt-3 space-y-1 text-[12.5px] text-text-muted">
                <p className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  {p.client}
                </p>
                {p.location && (
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    {p.location}
                  </p>
                )}
              </div>
              <p className="mt-3 text-[11px] font-mono text-text-muted">{p.contractType}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
