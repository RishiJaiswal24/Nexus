import { ModuleDef } from "@/lib/modules";

export default function StatusStrip({
  modules,
  loaded,
}: {
  modules: ModuleDef[];
  loaded: boolean;
}) {
  return (
    <div className="rounded-lg border border-ink-border bg-ink bg-grid overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <span className="font-mono text-[10.5px] uppercase tracking-widest text-text-inverse-muted">
          Project signal board
        </span>
        {loaded ? (
          <span className="font-mono text-[10.5px] uppercase tracking-widest text-signal-green flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-signal-green" />
            Live
          </span>
        ) : (
          <span className="font-mono text-[10.5px] uppercase tracking-widest text-signal-amber flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-signal-amber animate-pulse" />
            Loading
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 divide-x-0 sm:divide-x divide-ink-border/70 border-t border-ink-border/70">
        {modules.map((m) => (
          <div key={m.slug} className="px-5 py-4">
            <div className="font-mono text-2xl text-white tabular-nums">
              {m.metricValue}
            </div>
            <div className="mt-1 text-[11.5px] text-text-inverse-muted leading-snug">
              {m.metricLabel}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
