import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ModuleDef } from "@/lib/modules";

export default function ModuleCard({ m, hrefBase = "/modules" }: { m: ModuleDef; hrefBase?: string }) {
  return (
    <Link
      href={`${hrefBase}/${m.slug}`}
      className="group relative flex flex-col rounded-lg border border-paper-border bg-paper-card p-5 hover:border-accent/40 hover:shadow-[0_1px_0_0_rgba(0,0,0,0.02),0_8px_24px_-12px_rgba(23,44,97,0.18)] transition-all"
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent-soft text-accent">
            <m.icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </span>
          <span className="font-mono text-[11px] text-text-muted tabular-nums">
            MOD-{String(m.id).padStart(2, "0")}
          </span>
        </div>
        <ArrowUpRight
          className="h-4 w-4 text-text-muted group-hover:text-accent group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
          strokeWidth={1.75}
        />
      </div>

      <h3 className="mt-4 font-display font-semibold text-[15px] text-text-primary leading-snug">
        {m.name}
      </h3>
      <p className="mt-1.5 text-[13px] text-text-muted leading-relaxed">
        {m.tagline}
      </p>

      <div className="mt-4 pt-3.5 border-t border-paper-border flex items-center justify-between">
        <span className="text-[12px] text-text-muted">
          {m.capabilities.length} capabilities
        </span>
        {m.status === "active" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-signal-green-soft px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide text-signal-green">
            <span className="h-1.5 w-1.5 rounded-full bg-signal-green" />
            Live
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-signal-amber-soft px-2 py-0.5 text-[10.5px] font-mono uppercase tracking-wide text-signal-amber">
            <span className="h-1.5 w-1.5 rounded-full bg-signal-amber" />
            Planned
          </span>
        )}
      </div>
    </Link>
  );
}
