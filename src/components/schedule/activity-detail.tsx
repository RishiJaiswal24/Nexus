"use client";

import { useState } from "react";
import Link from "next/link";
import { GaugeCircle, FlagTriangleRight, Loader2, Play, FileStack, Pencil, GitBranch } from "lucide-react";
import { RiskAssessment, WhatIfResult } from "@/lib/schedule-engine";
import { ScheduleActivity } from "@/lib/schedule-data";
import { riskLevelStyle } from "@/lib/schedule-style";
import { KbDocument } from "@/lib/ingestion-data";

function SimMetric({
  label,
  before,
  after,
  worse,
}: {
  label: string;
  before: string;
  after: string;
  worse: boolean;
}) {
  const changed = before !== after;
  return (
    <div className="rounded-md border border-paper-border bg-paper-card px-2 py-1.5">
      <p className="font-mono text-[9.5px] uppercase tracking-wide text-text-muted">{label}</p>
      <p className="mt-0.5 font-mono text-[12px] tabular-nums">
        <span className="text-text-muted">{before}</span>
        {changed && (
          <>
            {" "}
            &rarr;{" "}
            <span className={worse ? "text-signal-red font-medium" : "text-signal-green font-medium"}>
              {after}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

export default function ActivityDetail({
  risk,
  onFlag,
  flagging,
  alreadyFlagged,
  onSimulate,
  documents = [],
  allActivities = [],
  onEdit,
}: {
  risk: RiskAssessment | null;
  onFlag: (risk: RiskAssessment) => void;
  flagging: boolean;
  alreadyFlagged: boolean;
  onSimulate: (activityId: string, delayDays: number) => WhatIfResult;
  documents?: KbDocument[];
  /** Full activity list, used to render predecessor/successor names instead of bare IDs. */
  allActivities?: ScheduleActivity[];
  onEdit?: (activity: ScheduleActivity) => void;
}) {
  const [delayDays, setDelayDays] = useState(7);
  const [simResult, setSimResult] = useState<WhatIfResult | null>(null);

  // A what-if result is only meaningful for the activity it was run
  // against. Without this, switching to a different activity kept showing
  // the previous activity's simulated float/risk/critical-path numbers as
  // if they belonged to the newly selected one. Adjusted during render
  // (React's recommended pattern for resetting state on a prop change)
  // rather than in an effect, to avoid an extra cascading render.
  const [lastActivityId, setLastActivityId] = useState<string | null>(risk?.activity.id ?? null);
  if ((risk?.activity.id ?? null) !== lastActivityId) {
    setLastActivityId(risk?.activity.id ?? null);
    setSimResult(null);
  }

  if (!risk) {
    return (
      <aside className="hidden lg:flex w-[26rem] xl:w-[30rem] shrink-0 flex-col border-l border-paper-border bg-paper items-center justify-center px-6 text-center min-h-[420px]">
        <GaugeCircle className="h-6 w-6 text-text-muted mb-2" strokeWidth={1.5} />
        <p className="text-[12.5px] text-text-muted leading-relaxed">
          Select an activity to see its risk breakdown and run a what-if
          delay simulation.
        </p>
      </aside>
    );
  }

  const a = risk.activity;
  const byId = new Map(allActivities.map((act) => [act.id, act]));
  const predecessors = a.predecessors.map((id) => byId.get(id)).filter((x): x is ScheduleActivity => !!x);
  const successors = allActivities.filter((act) => act.predecessors.includes(a.id));

  function runSimulation() {
    setSimResult(onSimulate(a.id, delayDays));
  }

  return (
    <aside className="hidden lg:flex w-[26rem] xl:w-[30rem] shrink-0 flex-col border-l border-paper-border bg-paper">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide ${riskLevelStyle[risk.riskLevel]}`}
            >
              {risk.riskLevel} risk
            </span>
            <span className="font-mono text-[11px] text-text-muted">score {risk.riskScore}/100</span>
            {a.percentComplete < 100 && (
              <span className="font-mono text-[11px] text-accent">{risk.delayProbability}% delay probability</span>
            )}
          </div>
          {onEdit && (
            <button
              onClick={() => onEdit(a)}
              className="inline-flex items-center gap-1 rounded-md border border-paper-border px-2 py-1 text-[11px] font-medium text-text-primary hover:border-accent/40 transition-colors shrink-0"
            >
              <Pencil className="h-3 w-3" strokeWidth={1.75} />
              Edit
            </button>
          )}
        </div>
        <p className="mt-2 font-mono text-[11px] text-text-muted">{a.id}</p>
        <h3 className="font-display font-semibold text-[13.5px] text-text-primary leading-snug">
          {a.name}
        </h3>
      </div>

      <div className="flex-1 px-5 pb-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-paper-border bg-paper-card p-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">Window</p>
            <p className="mt-1 text-[12.5px] font-medium text-text-primary">
              {a.startDate} &rarr; {a.finishDate}
            </p>
          </div>
          <div className="rounded-lg border border-paper-border bg-paper-card p-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">Total float</p>
            <p className="mt-1 text-[13px] font-medium text-text-primary tabular-nums">
              {a.totalFloat} day{a.totalFloat === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        {(predecessors.length > 0 || successors.length > 0) && (
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5 flex items-center gap-1.5">
              <GitBranch className="h-3 w-3" strokeWidth={1.75} />
              Dependencies
            </p>
            <div className="rounded-lg border border-paper-border bg-paper-card p-3 space-y-2.5">
              {predecessors.length > 0 && (
                <div>
                  <p className="text-[11px] text-text-muted mb-1">Depends on (must finish first)</p>
                  <ul className="space-y-1">
                    {predecessors.map((p) => (
                      <li key={p.id} className="text-[12.5px] text-text-primary leading-snug">
                        <span className="font-mono text-text-muted">{p.id}</span> &middot; {p.name}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {successors.length > 0 && (
                <div>
                  <p className="text-[11px] text-text-muted mb-1">Blocks (waiting on this)</p>
                  <ul className="space-y-1">
                    {successors.map((s) => (
                      <li key={s.id} className="text-[12.5px] text-text-primary leading-snug">
                        <span className="font-mono text-text-muted">{s.id}</span> &middot; {s.name}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {predecessors.length === 0 && successors.length === 0 && onEdit && (
          <button
            onClick={() => onEdit(a)}
            className="w-full flex items-center gap-2 rounded-lg border border-dashed border-paper-border bg-paper-card p-3 text-left hover:border-accent/40 transition-colors"
          >
            <GitBranch className="h-3.5 w-3.5 text-text-muted shrink-0" strokeWidth={1.75} />
            <span className="text-[12px] text-text-muted leading-snug">
              No dependencies set &mdash; this activity currently starts on day one with no
              predecessor. Click to add one (e.g. this can&rsquo;t start until another activity
              finishes).
            </span>
          </button>
        )}

        {(a.actualStartIso || a.actualFinishIso) && (
          <div className="rounded-lg border border-paper-border bg-paper-card p-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">As-built</p>
            <p className="mt-1 text-[12.5px] font-medium text-text-primary">
              {a.actualStartIso ?? "\u2014"} &rarr; {a.actualFinishIso ?? "in progress"}
            </p>
          </div>
        )}

        {a.linkedDocId && documents.find((d) => d.id === a.linkedDocId) && (
          <Link
            href="/modules/ingestion"
            className="flex items-start gap-2 rounded-lg border border-accent/30 bg-accent-soft/40 p-2.5 hover:border-accent/60 transition-colors"
          >
            <FileStack className="h-3.5 w-3.5 mt-0.5 shrink-0 text-accent" strokeWidth={1.75} />
            <span className="text-[12px] text-text-primary leading-snug">
              Linked document: <span className="font-medium">{documents.find((d) => d.id === a.linkedDocId)?.name}</span>
            </span>
          </Link>
        )}

        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            Risk factors
          </p>
          <ul className="space-y-1.5">
            {risk.riskFactors.map((f, i) => (
              <li
                key={i}
                className="rounded-lg border border-paper-border bg-paper-card p-3 text-[12.5px] text-text-primary leading-snug"
              >
                {f}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1.5">
            What-if: delay this activity
          </p>
          <div className="rounded-lg border border-paper-border bg-paper-card p-3.5">
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={1}
                max={60}
                value={delayDays}
                onChange={(e) => setDelayDays(Number(e.target.value))}
                className="flex-1 accent-accent"
              />
              <span className="w-14 text-right font-mono text-[12.5px] text-text-primary tabular-nums">
                {delayDays}d
              </span>
            </div>
            <button
              onClick={runSimulation}
              className="mt-3 w-full flex items-center justify-center gap-1.5 rounded-md border border-paper-border px-3 py-2 text-[12px] font-medium text-text-primary hover:border-accent/40 transition-colors"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
              Simulate {delayDays}-day delay
            </button>
            {simResult && (
              <div className="mt-3 rounded-md bg-paper px-3 py-2.5 text-[12px] leading-relaxed">
                <p className="text-text-primary">
                  Project finish: <span className="font-mono">{simResult.baselineFinish}</span> &rarr;{" "}
                  <span
                    className={`font-mono font-medium ${simResult.deltaDays > 0 ? "text-signal-red" : "text-signal-green"}`}
                  >
                    {simResult.simulatedFinish}
                  </span>
                </p>
                <p className="mt-1 text-text-muted">
                  {simResult.deltaDays > 0
                    ? `Project finish slips by ${simResult.deltaDays} day${simResult.deltaDays === 1 ? "" : "s"}.`
                    : `No impact \u2014 ${a.totalFloat} day${a.totalFloat === 1 ? "" : "s"} of float absorbs this delay.`}
                </p>

                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  <SimMetric
                    label="Float"
                    before={`${simResult.baselineFloat}d`}
                    after={`${simResult.simulatedFloat}d`}
                    worse={simResult.simulatedFloat < simResult.baselineFloat}
                  />
                  <SimMetric
                    label="Risk score"
                    before={`${simResult.baselineRiskScore}`}
                    after={`${simResult.simulatedRiskScore}`}
                    worse={simResult.simulatedRiskScore > simResult.baselineRiskScore}
                  />
                  <SimMetric
                    label="Delay prob."
                    before={`${simResult.baselineDelayProbability}%`}
                    after={`${simResult.simulatedDelayProbability}%`}
                    worse={simResult.simulatedDelayProbability > simResult.baselineDelayProbability}
                  />
                </div>

                <p className="mt-2 text-text-muted">
                  {simResult.baselineIsCritical === simResult.simulatedIsCritical
                    ? simResult.simulatedIsCritical
                      ? "This activity stays on the critical path."
                      : "This activity stays off the critical path."
                    : simResult.simulatedIsCritical
                    ? "This activity becomes critical (float drops to zero)."
                    : "This activity leaves the critical path."}
                </p>

                {simResult.newlyCritical.length > 0 && (
                  <p className="mt-1 text-text-muted">
                    Newly critical elsewhere: {simResult.newlyCritical.join(", ")}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <button
          onClick={() => onFlag(risk)}
          disabled={flagging || alreadyFlagged || risk.riskLevel === "Low"}
          className="w-full flex items-center justify-center gap-2 rounded-md bg-ink text-white text-[12.5px] font-medium py-2.5 hover:bg-ink/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {flagging ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
          ) : (
            <FlagTriangleRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
          {alreadyFlagged
            ? "Already in risk log"
            : risk.riskLevel === "Low"
            ? "Low risk \u2014 nothing to escalate"
            : "Escalate to risk log"}
        </button>
      </div>
    </aside>
  );
}
