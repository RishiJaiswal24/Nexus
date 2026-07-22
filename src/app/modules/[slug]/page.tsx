import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Circle } from "lucide-react";
import { getModule, modules } from "@/lib/modules";

export function generateStaticParams() {
  return modules.filter((m) => m.status !== "active").map((m) => ({ slug: m.slug }));
}

export default async function ModulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const mod = getModule(slug);
  if (!mod) notFound();

  const next = modules.find((m) => m.id === mod.id + 1);

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[13px] text-text-muted hover:text-accent transition-colors"
      >
        <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
        Dashboard
      </Link>

      <div className="mt-5 flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <mod.icon className="h-6 w-6" strokeWidth={1.75} />
        </span>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
            Module {String(mod.id).padStart(2, "0")}
          </p>
          <h1 className="font-display font-semibold text-[24px] text-text-primary tracking-tight leading-snug">
            {mod.name}
          </h1>
          <p className="mt-1.5 text-[14px] text-text-muted leading-relaxed max-w-xl">
            {mod.description}
          </p>
        </div>
      </div>

      <div className="mt-8 rounded-lg border border-dashed border-paper-border bg-paper-card px-5 py-4 flex items-center gap-3">
        <span className="h-2 w-2 rounded-full bg-signal-amber shrink-0" />
        <p className="text-[13px] text-text-muted">
          This module hasn&rsquo;t been built yet &mdash; this is the planned
          scope. Say the word and we&rsquo;ll implement it next.
        </p>
      </div>

      <div className="mt-8">
        <h2 className="font-display font-semibold text-[14px] text-text-primary mb-3">
          Planned capabilities
        </h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 rounded-lg border border-paper-border bg-paper-card p-5">
          {mod.capabilities.map((c) => (
            <li
              key={c}
              className="flex items-start gap-2.5 text-[13.5px] text-text-primary"
            >
              <Circle
                className="h-[7px] w-[7px] mt-1.5 shrink-0 text-text-muted fill-current"
                strokeWidth={0}
              />
              {c}
            </li>
          ))}
        </ul>
      </div>

      {next && (
        <div className="mt-8 flex justify-end">
          <Link
            href={`/modules/${next.slug}`}
            className="inline-flex items-center gap-1.5 text-[13px] text-text-muted hover:text-accent transition-colors"
          >
            Next: {next.shortName}
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
      )}
    </div>
  );
}
