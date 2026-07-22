"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ChevronLeft,
  GaugeCircle,
  ClipboardList,
  Plus,
  Settings,
  Upload,
  Users,
  AlertOctagon,
  FlagTriangleRight,
  Layers,
} from "lucide-react";
import EmptyState from "@/components/empty-state";
import { seedKbDocuments, KbDocument } from "@/lib/ingestion-data";
import { getDocumentsByProject } from "@/lib/ingestion/db";
import {
  RiskLogRecord,
  ScheduleActivity,
  ScheduleSettings,
  WorkforceResource,
  Schedule,
  defaultScheduleSettings,
} from "@/lib/schedule-data";
import { CreateActivityInput, UpdateActivityInput, FloatHistoryPoint } from "@/lib/server/schedule-store";
import { fetchWeatherOutlook, WeatherOutlook } from "@/lib/weather-service";
import {
  calculateCpm,
  assessRisks,
  summarizeSchedule,
  simulateDelay,
  deterministicMitigationPlan,
  RiskAssessment,
  ScheduleCycleError,
} from "@/lib/schedule-engine";
import ScheduleSummaryStrip from "@/components/schedule/schedule-summary";
import ActivityTable from "@/components/schedule/activity-table";
import ActivityDetail from "@/components/schedule/activity-detail";
import RiskLog from "@/components/schedule/risk-log";
import RiskDetail from "@/components/schedule/risk-detail";
import AddActivityModal from "@/components/schedule/add-activity-modal";
import ScheduleSettingsModal from "@/components/schedule/schedule-settings-modal";
import ImportActivitiesModal from "@/components/schedule/import-activities-modal";
import WorkforceResources from "@/components/schedule/workforce-resources";

type Tab = "schedule" | "log" | "resources";

export default function ScheduleRiskPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [activeScheduleId, setActiveScheduleId] = useState<string | null>(null);
  const [loadingSchedules, setLoadingSchedules] = useState(true);

  const [tab, setTab] = useState<Tab>("schedule");
  const [documents, setDocuments] = useState<KbDocument[]>([]);
  const [activities, setActivities] = useState<ScheduleActivity[]>([]);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [riskLog, setRiskLog] = useState<RiskLogRecord[]>([]);
  const [selectedRiskId, setSelectedRiskId] = useState<string | null>(null);
  const [flaggingId, setFlaggingId] = useState<string | null>(null);
  const [showAddActivity, setShowAddActivity] = useState(false);
  const [editingActivity, setEditingActivity] = useState<ScheduleActivity | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [settings, setSettings] = useState<ScheduleSettings>(defaultScheduleSettings);
  const [resources, setResources] = useState<WorkforceResource[]>([]);
  const [floatHistory, setFloatHistory] = useState<Map<string, FloatHistoryPoint[]>>(new Map());
  const [weatherOutlook, setWeatherOutlook] = useState<WeatherOutlook>(new Map());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingSchedules(true);
      try {
        const res = await fetch(`/api/schedule/schedules?projectId=${projectId}`);
        const data = await res.json();
        if (!cancelled && Array.isArray(data.records)) setSchedules(data.records);
      } catch {
        // Backend unreachable — schedule picker stays empty.
      } finally {
        if (!cancelled) setLoadingSchedules(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const docs = await getDocumentsByProject(projectId);
        if (!cancelled) setDocuments(docs.length > 0 ? docs : seedKbDocuments);
      } catch {
        if (!cancelled) setDocuments(seedKbDocuments);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    if (!activeScheduleId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/schedule/activities?projectId=${projectId}&scheduleIds=${activeScheduleId}`);
        const data = await res.json();
        if (cancelled || !Array.isArray(data.records)) return;
        setActivities(data.records);
      } catch {
        // Backend unreachable — schedule stays empty rather than showing stale data.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, activeScheduleId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/schedule/risks?projectId=${projectId}`);
        const data = await res.json();
        if (cancelled || !Array.isArray(data.records)) return;
        setRiskLog(data.records);
      } catch {
        // Backend unreachable — risk log stays empty rather than showing stale data.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/schedule/settings");
        const data = await res.json();
        if (!cancelled && data.settings) setSettings(data.settings);
      } catch {
        // Fall back to the client-side default (today, 5-day calendar) until saved.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/schedule/resources");
        const data = await res.json();
        if (!cancelled && Array.isArray(data.records)) setResources(data.records);
      } catch {
        // Backend unreachable — contention checks fall back to a default capacity.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Live weather forecast — only fetched once a project site location is
  // configured in settings. Falls back to the seasonal heuristic in
  // schedule-engine.ts for any activity outside the forecast window or if
  // this fetch fails/is unconfigured.
  useEffect(() => {
    if (settings.siteLat == null || settings.siteLon == null) {
      const handle = setTimeout(() => setWeatherOutlook(new Map()), 0);
      return () => clearTimeout(handle);
    }
    let cancelled = false;
    fetchWeatherOutlook(settings.siteLat, settings.siteLon).then((outlook) => {
      if (!cancelled) setWeatherOutlook(outlook);
    });
    return () => {
      cancelled = true;
    };
  }, [settings.siteLat, settings.siteLon]);

  // Wrapped so the hook itself never throws — the linter (and the React
  // Compiler) require useMemo to be called unconditionally, so the
  // try/catch lives inside the memoized callback instead of around it.
  const cpmOutcome = useMemo(() => {
    try {
      return { ok: true as const, cpm: calculateCpm(activities, settings) };
    } catch (err) {
      if (err instanceof ScheduleCycleError) return { ok: false as const, error: err };
      throw err;
    }
  }, [activities, settings]);
  const cpm = cpmOutcome.ok ? cpmOutcome.cpm : null;
  const cycleError = cpmOutcome.ok ? null : cpmOutcome.error;

  // Record float snapshots (throttled server-side) once per successful CPM run,
  // so the predictive layer can compute a real float-erosion-rate signal over time.
  useEffect(() => {
    if (!cpm) return;
    const incomplete = cpm.activities.filter((a) => a.percentComplete < 100);
    if (incomplete.length === 0) return;
    fetch("/api/schedule/float-history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        snapshots: incomplete.map((a) => ({ activityId: a.id, totalFloat: a.totalFloat })),
      }),
    }).catch(() => {
      // Snapshot recording is best-effort; a failure just means one fewer erosion data point.
    });

    const ids = incomplete.map((a) => a.id).join(",");
    fetch(`/api/schedule/float-history?activityIds=${encodeURIComponent(ids)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!data.history) return;
        setFloatHistory(new Map(Object.entries(data.history)));
      })
      .catch(() => {
        // Leave existing float history in place on failure.
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpm?.activities.map((a) => `${a.id}:${a.totalFloat}`).join("|")]);

  const risks: RiskAssessment[] = useMemo(
    () => (cpm ? assessRisks(cpm.activities, documents, resources, floatHistory, settings, weatherOutlook) : []),
    [cpm, documents, resources, floatHistory, settings, weatherOutlook]
  );
  const summary = useMemo(() => (cpm ? summarizeSchedule(cpm, risks) : null), [cpm, risks]);
  const selectedRisk = risks.find((r) => r.activity.id === selectedActivityId) ?? null;
  const selectedLogRecord = riskLog.find((r) => r.id === selectedRiskId) ?? null;

  const flaggedActivityIds = new Set(riskLog.map((r) => r.activityId));

  function handleSimulate(activityId: string, delayDays: number) {
    return simulateDelay(
      activities,
      settings,
      activityId,
      delayDays,
      documents,
      resources,
      floatHistory,
      weatherOutlook
    );
  }

  async function handleCreateActivity(input: CreateActivityInput) {
    try {
      const res = await fetch("/api/schedule/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, projectId, scheduleId: activeScheduleId ?? undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error);
      setActivities((prev) => [...prev, data.record]);
      setShowAddActivity(false);
      setSelectedActivityId(data.record.id);
    } catch {
      // Leave the modal open on failure so the user's input isn't lost.
    }
  }

  async function handleUpdateActivity(id: string, patch: UpdateActivityInput) {
    try {
      const res = await fetch(`/api/schedule/activities/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error);
      setActivities((prev) => prev.map((a) => (a.id === id ? data.record : a)));
      setEditingActivity(null);
    } catch {
      // Leave the modal open on failure so the user's edits aren't lost.
    }
  }

  function handleImported(records: ScheduleActivity[]) {
    setActivities((prev) => {
      const byId = new Map(prev.map((a) => [a.id, a]));
      for (const r of records) byId.set(r.id, r);
      return Array.from(byId.values());
    });
  }

  async function handleSaveSettings(patch: Partial<ScheduleSettings>) {
    try {
      const res = await fetch("/api/schedule/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        setSettings(data.settings);
        setShowSettings(false);
      }
    } catch {
      // Leave the modal open on failure.
    }
  }

  async function handleCreateResource(input: Omit<WorkforceResource, "id">) {
    try {
      const res = await fetch("/api/schedule/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (res.ok && data.record) setResources((prev) => [...prev, data.record]);
    } catch {
      // Best-effort; the panel keeps whatever was already loaded.
    }
  }

  async function handleUpdateResource(id: string, patch: Partial<WorkforceResource>) {
    setResources((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    try {
      const res = await fetch(`/api/schedule/resources/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.record) setResources((prev) => prev.map((r) => (r.id === id ? data.record : r)));
    } catch {
      // Optimistic update stands even if the backend write fails.
    }
  }

  async function handleDeleteResource(id: string) {
    setResources((prev) => prev.filter((r) => r.id !== id));
    try {
      await fetch(`/api/schedule/resources/${id}`, { method: "DELETE" });
    } catch {
      // Optimistic removal stands even if the backend write fails.
    }
  }

  async function handleFlag(risk: RiskAssessment) {
    if (flaggingId || !cpm) return;
    setFlaggingId(risk.activity.id);

    let mitigationPlan: string;
    try {
      const res = await fetch("/api/schedule/mitigation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityId: risk.activity.id,
          activityName: risk.activity.name,
          discipline: risk.activity.discipline,
          riskLevel: risk.riskLevel,
          riskScore: risk.riskScore,
          riskFactors: risk.riskFactors,
          startDate: risk.activity.startDate,
          finishDate: risk.activity.finishDate,
          totalFloat: risk.activity.totalFloat,
          projectFinish: cpm.projectFinish,
          delayProbability: risk.delayProbability,
        }),
      });
      const data = await res.json();
      if (!res.ok || typeof data.text !== "string") throw new Error(data?.error);
      mitigationPlan = data.text;
    } catch {
      mitigationPlan = deterministicMitigationPlan(risk);
    }

    try {
      const res = await fetch("/api/schedule/risks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityId: risk.activity.id,
          activityName: risk.activity.name,
          discipline: risk.activity.discipline,
          riskLevel: risk.riskLevel,
          riskScore: risk.riskScore,
          riskFactors: risk.riskFactors,
          startDate: risk.activity.startDate,
          finishDate: risk.activity.finishDate,
          totalFloat: risk.activity.totalFloat,
          flaggedBy: "Draft — not yet assigned",
          mitigationPlan,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error);
      setRiskLog((prev) => [data.record, ...prev]);
      setSelectedRiskId(data.record.id);
      setTab("log");
    } catch {
      // Backend unreachable — leave the activity selected rather than losing the plan silently.
    } finally {
      setFlaggingId(null);
    }
  }

  function handleViewActivity(activityId: string) {
    setSelectedActivityId(activityId);
    setTab("schedule");
  }

  async function handleStatusChange(id: string, status: RiskLogRecord["status"]) {
    setRiskLog((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      const res = await fetch(`/api/schedule/risks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (res.ok && data.record) {
        setRiskLog((prev) => prev.map((r) => (r.id === id ? data.record : r)));
      }
    } catch {
      // Optimistic update stands even if the backend write fails.
    }
  }

  if (!activeScheduleId) {
    return (
      <div className="flex flex-col">
        <div className="border-b border-paper-border bg-paper-card px-6 pt-4 pb-4">
          <Link
            href={`/projects/${projectId}`}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-accent transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
            Project Overview
          </Link>
          <div className="mt-2">
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Schedule</p>
            <h1 className="font-display font-semibold text-[20px] text-text-primary tracking-tight leading-snug">
              Predictive Schedule Risk Engine
            </h1>
            <p className="mt-1 text-[12.5px] text-text-muted">
              A project holds several schedules — Master, Civil, Mechanical, Electrical, Procurement,
              Commissioning. Pick one to analyze; CPM and risk only ever run on the activities in that
              schedule.
            </p>
          </div>
        </div>

        <div className="px-6 py-5 max-w-2xl">
          {loadingSchedules ? (
            <p className="text-[13px] text-text-muted">Loading schedules&hellip;</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {schedules.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setActiveScheduleId(s.id)}
                  className="flex items-center gap-3 rounded-lg border border-paper-border bg-paper-card p-4 text-left hover:border-accent/40 hover:shadow-sm transition-all"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent-soft text-accent shrink-0">
                    <Layers className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display font-semibold text-[14px] text-text-primary truncate">
                      {s.name}
                    </span>
                    <span className="block text-[11.5px] text-text-muted">{s.source}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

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

        <div className="mt-2 flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
              Schedule
            </p>
            <h1 className="font-display font-semibold text-[20px] text-text-primary tracking-tight leading-snug">
              Predictive Schedule Risk Engine
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {activeScheduleId && (
              <select
                value={activeScheduleId}
                onChange={(e) => setActiveScheduleId(e.target.value)}
                className="rounded-md border border-paper-border px-2.5 py-1.5 text-[12.5px] font-medium text-text-primary bg-white"
              >
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => setShowSettings(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-border px-3 py-1.5 text-[12.5px] font-medium text-text-primary hover:border-accent/40 transition-colors"
            >
              <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
              {settings.projectStartIso} &middot; {settings.calendar}
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-5 flex-wrap">
          <div className="flex gap-5">
            <TabButton
              active={tab === "schedule"}
              onClick={() => setTab("schedule")}
              icon={<GaugeCircle className="h-[15px] w-[15px]" strokeWidth={1.75} />}
              label={`Schedule${activities.length ? ` (${activities.length})` : ""}`}
            />
            <TabButton
              active={tab === "log"}
              onClick={() => setTab("log")}
              icon={<ClipboardList className="h-[15px] w-[15px]" strokeWidth={1.75} />}
              label={`Risk Log${riskLog.length ? ` (${riskLog.length})` : ""}`}
            />
            <TabButton
              active={tab === "resources"}
              onClick={() => setTab("resources")}
              icon={<Users className="h-[15px] w-[15px]" strokeWidth={1.75} />}
              label={`Workforce${resources.length ? ` (${resources.length})` : ""}`}
            />
          </div>
          <div className="mb-2 flex items-center gap-2">
            <button
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-border px-3 py-1.5 text-[12.5px] font-medium text-text-primary hover:border-accent/40 transition-colors"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
              Import
            </button>
            <button
              onClick={() => setShowAddActivity(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-1.5 text-[12.5px] font-medium hover:bg-ink/90 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Add activity
            </button>
          </div>
        </div>
      </div>

      {tab === "schedule" && summary && (
        <div className="px-6 pt-4">
          <ScheduleSummaryStrip summary={summary} />
        </div>
      )}

      <div className="flex flex-1">
        {tab === "schedule" ? (
          cycleError ? (
            <CycleBlockedState error={cycleError} />
          ) : activities.length === 0 ? (
            <EmptyScheduleState onAdd={() => setShowAddActivity(true)} />
          ) : (
            <>
              <ActivityTable risks={risks} selectedId={selectedActivityId} onSelect={setSelectedActivityId} />
              <ActivityDetail
                risk={selectedRisk}
                onFlag={handleFlag}
                flagging={flaggingId === selectedRisk?.activity.id}
                alreadyFlagged={selectedRisk ? flaggedActivityIds.has(selectedRisk.activity.id) : false}
                onSimulate={handleSimulate}
                documents={documents}
                allActivities={activities}
                onEdit={(a) => setEditingActivity(a)}
              />
            </>
          )
        ) : tab === "log" ? (
          riskLog.length === 0 ? (
            <EmptyState
              icon={FlagTriangleRight}
              title="No risks flagged yet"
              description="This is a real, empty risk log — flag a risk from the schedule assessment and it will show up here with its mitigation plan and audit trail."
              action={{ label: "Go to Schedule Risk", onClick: () => setTab("schedule") }}
            />
          ) : (
            <>
              <RiskLog records={riskLog} selectedId={selectedRiskId} onSelect={setSelectedRiskId} />
              <RiskDetail
                record={selectedLogRecord}
                onClose={() => setSelectedRiskId(null)}
                onStatusChange={handleStatusChange}
                onViewActivity={handleViewActivity}
              />
            </>
          )
        ) : (
          <div className="flex-1 px-6 py-5">
            <WorkforceResources
              resources={resources}
              onCreate={handleCreateResource}
              onUpdate={handleUpdateResource}
              onDelete={handleDeleteResource}
            />
          </div>
        )}
      </div>

      {showAddActivity && (
        <AddActivityModal
          existingActivities={activities}
          documents={documents}
          onClose={() => setShowAddActivity(false)}
          onCreate={handleCreateActivity}
        />
      )}

      {editingActivity && (
        <AddActivityModal
          activity={editingActivity}
          existingActivities={activities}
          documents={documents}
          onClose={() => setEditingActivity(null)}
          onUpdate={handleUpdateActivity}
        />
      )}

      {showSettings && (
        <ScheduleSettingsModal
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
        />
      )}

      {showImport && (
        <ImportActivitiesModal
          projectId={projectId}
          scheduleId={activeScheduleId ?? undefined}
          onClose={() => setShowImport(false)}
          onImported={handleImported}
        />
      )}
    </div>
  );
}

function CycleBlockedState({ error }: { error: ScheduleCycleError }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
      <AlertOctagon className="h-7 w-7 text-signal-red mb-3" strokeWidth={1.5} />
      <p className="text-[14px] font-medium text-text-primary">Circular dependency detected</p>
      <p className="mt-1.5 max-w-md text-[12.5px] text-text-muted leading-relaxed">
        The critical path can&rsquo;t be calculated until this is fixed. The following activities form a
        predecessor cycle:
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-1.5 max-w-md">
        {error.cycleActivityIds.map((id) => (
          <span
            key={id}
            className="rounded-full bg-signal-red-soft px-2.5 py-1 text-[11px] font-mono text-signal-red"
          >
            {id}
          </span>
        ))}
      </div>
      <p className="mt-3 max-w-md text-[12px] text-text-muted leading-relaxed">
        Edit one of these activities&rsquo; predecessors to break the loop, then the schedule and risk
        assessment will recalculate automatically.
      </p>
    </div>
  );
}

function EmptyScheduleState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
      <GaugeCircle className="h-7 w-7 text-text-muted mb-3" strokeWidth={1.5} />
      <p className="text-[14px] font-medium text-text-primary">No schedule activities yet</p>
      <p className="mt-1.5 max-w-sm text-[12.5px] text-text-muted leading-relaxed">
        This is a real, empty schedule — add your project&rsquo;s activities to get a critical
        path model and live risk assessment.
      </p>
      <button
        onClick={onAdd}
        className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3.5 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
        Add first activity
      </button>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 pb-3 text-[13px] border-b-2 transition-colors ${
        active
          ? "border-accent text-text-primary font-medium"
          : "border-transparent text-text-muted hover:text-text-primary"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
