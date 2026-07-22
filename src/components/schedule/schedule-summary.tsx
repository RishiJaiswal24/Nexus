import { ScheduleSummary } from "@/lib/schedule-engine";

export default function ScheduleSummaryStrip({ summary }: { summary: ScheduleSummary }) {
  return (
    <div className="rounded-lg border border-ink-border bg-ink bg-grid overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <span className="font-mono text-[10.5px] uppercase tracking-widest text-text-inverse-muted">
          Critical path model
        </span>
        <span className="font-mono text-[10.5px] uppercase tracking-widest text-signal-green flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-signal-green" />
          Recomputed live from the schedule
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-ink-border/70 border-t border-ink-border/70">
        <div className="px-5 py-4">
          <div className="font-mono text-2xl text-white tabular-nums">{summary.projectFinish}</div>
          <div className="mt-1 text-[11.5px] text-text-inverse-muted leading-snug">forecast finish</div>
        </div>
        <Stat value={summary.projectDurationDays} label="project days" />
        <Stat value={summary.criticalCount} label="on critical path" />
        <Stat value={summary.criticalRiskCount} label="critical risk" />
        <Stat value={summary.highRiskCount} label="high risk" />
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="px-5 py-4">
      <div className="font-mono text-2xl text-white tabular-nums">{value}</div>
      <div className="mt-1 text-[11.5px] text-text-inverse-muted leading-snug">{label}</div>
    </div>
  );
}
