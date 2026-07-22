"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ShieldAlert, GaugeCircle, MessagesSquare, Truck, Building2, MapPin, Calendar } from "lucide-react";
import StatusStrip from "@/components/status-strip";
import ModuleCard from "@/components/module-card";
import ProgramRiskSummary from "@/components/program-risk-summary";
import { modules as baseModules, ModuleDef } from "@/lib/modules";
import type { Project } from "@/lib/project-data";
import { seedKbDocuments } from "@/lib/ingestion-data";
import { getDocumentsByProject } from "@/lib/ingestion/db";

export default function ProjectOverviewPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [project, setProject] = useState<Project | null>(null);
  const [modules, setModules] = useState<ModuleDef[]>(baseModules);
  const [loaded, setLoaded] = useState(false);
  const [riskStats, setRiskStats] = useState({
    openDeviations: 0,
    atRiskActivities: 0,
    openRfis: 0,
    shipmentsAtRisk: 0,
  });

  useEffect(() => {
    fetch(`/api/projects/${projectId}`)
      .then((r) => r.json())
      .then((data) => setProject(data.record ?? null))
      .catch(() => {});
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = [...baseModules];
      const setMetric = (slug: string, value: string) => {
        const idx = next.findIndex((m) => m.slug === slug);
        if (idx >= 0) next[idx] = { ...next[idx], metricValue: value };
      };

      try {
        // Compliance is project-scoped end to end already; the rest of the
        // module APIs are still being ported to accept ?projectId= (see
        // redesign build order) — those show platform-wide figures for now.
        const [deviationsRes, summaryRes, docs] = await Promise.all([
          fetch(`/api/compliance/deviations?projectId=${projectId}`).then((r) => r.json()),
          fetch("/api/dashboard/summary").then((r) => r.json()),
          getDocumentsByProject(projectId).catch(() => []),
        ]);

        const docCount = docs.length > 0 ? docs.length : 0;
        setMetric("ingestion", String(docCount));
        setMetric("knowledge", String(docCount || seedKbDocuments.length));

        const openDeviations = Array.isArray(deviationsRes.records)
          ? deviationsRes.records.filter((d: { status: string }) => d.status === "Open").length
          : 0;
        setMetric("compliance", String(openDeviations));
        setMetric("supply-chain", String(summaryRes?.supplyChain?.shipmentsTracked ?? 0));
        setMetric("rfi-intelligence", String(summaryRes?.rfi?.open ?? 0));
        setMetric(
          "commissioning",
          `${summaryRes?.commissioning?.testsCompleted ?? 0}/${summaryRes?.commissioning?.totalTests ?? 0}`
        );
        setMetric("schedule-risk", String(summaryRes?.scheduleRisk?.openCriticalRisks ?? 0));

        if (!cancelled) {
          setRiskStats({
            openDeviations,
            atRiskActivities: summaryRes?.scheduleRisk?.openCriticalRisks ?? 0,
            openRfis: summaryRes?.rfi?.open ?? 0,
            shipmentsAtRisk: summaryRes?.supplyChain?.delayed ?? 0,
          });
        }
      } catch {
        // Leave placeholders at their defaults.
      } finally {
        if (!cancelled) {
          setModules(next);
          setLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const hrefBase = `/projects/${projectId}`;

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 space-y-8">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
          {project?.code ?? "…"}
        </p>
        <h1 className="mt-1.5 font-display font-semibold text-[26px] text-text-primary tracking-tight">
          {project?.name ?? "Loading project…"}
        </h1>
        {project && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-text-muted">
            <span className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              {project.client}
            </span>
            {project.location && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
                {project.location}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} />
              {project.startDateIso}
              {project.targetCompletionIso ? ` → ${project.targetCompletionIso}` : ""}
            </span>
          </div>
        )}
      </div>

      <StatusStrip modules={modules} loaded={loaded} />

      <ProgramRiskSummary
        stats={[
          { label: "Open deviations", value: riskStats.openDeviations, href: `${hrefBase}/compliance`, icon: ShieldAlert },
          { label: "At-risk activities", value: riskStats.atRiskActivities, href: `${hrefBase}/schedule-risk`, icon: GaugeCircle },
          { label: "Open RFIs", value: riskStats.openRfis, href: `${hrefBase}/rfi-intelligence`, icon: MessagesSquare },
          { label: "Shipments at risk", value: riskStats.shipmentsAtRisk, href: `${hrefBase}/supply-chain`, icon: Truck },
        ]}
      />

      <div>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-display font-semibold text-[15px] text-text-primary">Modules</h2>
          <span className="text-[12px] text-text-muted font-mono">{modules.length} total</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m) => (
            <ModuleCard key={m.slug} m={m} hrefBase={hrefBase} />
          ))}
        </div>
      </div>
    </div>
  );
}
