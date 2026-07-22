import Link from "next/link";
import { LucideIcon } from "lucide-react";

export interface ProgramRiskStat {
  label: string;
  value: number;
  href: string;
  icon: LucideIcon;
}

/**
 * The single cross-module view judges see first: open deviations, at-risk
 * schedule activities, open RFIs, and shipments at risk — pulled from the
 * same real per-module counts as the module cards below, just grouped by
 * "needs attention now" instead of by module.
 */
export default function ProgramRiskSummary({ stats }: { stats: ProgramRiskStat[] }) {
  return (
    <div className="rounded-lg border border-paper-border bg-paper-card overflow-hidden">
      <div className="px-5 pt-4 pb-3 border-b border-paper-border">
        <span className="font-mono text-[10.5px] uppercase tracking-widest text-text-muted">
          Program risk summary &middot; across all modules
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x-0 sm:divide-x divide-paper-border">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="px-5 py-4 hover:bg-paper transition-colors group"
          >
            <div className="flex items-center gap-2">
              <s.icon
                className={`h-4 w-4 ${s.value > 0 ? "text-signal-red" : "text-text-muted"}`}
                strokeWidth={1.75}
              />
              <span
                className={`font-mono text-2xl tabular-nums ${
                  s.value > 0 ? "text-signal-red" : "text-text-primary"
                }`}
              >
                {s.value}
              </span>
            </div>
            <div className="mt-1 text-[11.5px] text-text-muted leading-snug group-hover:text-text-primary transition-colors">
              {s.label}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
