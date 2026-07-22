import { CommissioningProgress } from "@/lib/commissioning-engine";

export default function CommissioningSummaryStrip({ progress }: { progress: CommissioningProgress }) {
  const readinessStyle =
    progress.readiness === "Ready for turnover"
      ? "text-signal-green"
      : progress.readiness === "Blocked \u2014 open fails"
      ? "text-signal-red"
      : "text-text-primary";

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
      <Stat label="Total tests" value={String(progress.total)} />
      <Stat label="Passed" value={String(progress.pass)} accent="text-signal-green" />
      <Stat label="Failed" value={String(progress.fail)} accent={progress.fail > 0 ? "text-signal-red" : undefined} />
      <Stat
        label="Retest"
        value={String(progress.retest)}
        accent={progress.retest > 0 ? "text-signal-amber" : undefined}
      />
      <Stat label="Readiness" value={progress.readiness} accent={readinessStyle} small />
      <div className="col-span-2 sm:col-span-5 h-1.5 rounded-full bg-paper-border overflow-hidden">
        <div
          className="h-full bg-accent transition-all"
          style={{ width: `${progress.percentComplete}%` }}
        />
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
  small,
}: {
  label: string;
  value: string;
  accent?: string;
  small?: boolean;
}) {
  return (
    <div className="rounded-lg border border-paper-border bg-paper-card px-3 py-2.5">
      <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">{label}</p>
      <p className={`mt-0.5 font-display font-semibold ${small ? "text-[13px]" : "text-[18px]"} ${accent ?? "text-text-primary"}`}>
        {value}
      </p>
    </div>
  );
}
