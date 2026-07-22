"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Radio, FolderKanban } from "lucide-react";
import { modules } from "@/lib/modules";

/** Extracts the active projectId from the URL, if we're inside a project
 * workspace (`/projects/[projectId]/...`). Everything in the sidebar keys
 * off this — no page should have to independently figure out which
 * project it's scoped to. */
function useActiveProjectId(pathname: string): string | null {
  const match = pathname.match(/^\/projects\/([^/]+)/);
  if (!match || match[1] === "new") return null;
  return match[1];
}

export default function Sidebar() {
  const pathname = usePathname();
  const projectId = useActiveProjectId(pathname);

  return (
    <aside className="hidden md:flex w-64 shrink-0 flex-col bg-ink text-text-inverse border-r border-ink-border bg-grid sticky top-0 h-screen">
      <div className="px-5 pt-6 pb-5 border-b border-ink-border/70">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-white font-display font-bold text-sm">
            N
          </span>
          <span className="font-display font-semibold text-[15px] tracking-tight text-white">
            Nexus
          </span>
        </Link>
        <p className="mt-2 text-[11px] leading-snug text-text-inverse-muted font-mono uppercase tracking-wide">
          Project Intelligence Platform
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        <SidebarLink
          href="/"
          active={pathname === "/"}
          icon={<LayoutGrid className="h-[17px] w-[17px]" strokeWidth={1.75} />}
          label="Dashboard"
        />
        <SidebarLink
          href="/projects"
          active={pathname === "/projects"}
          icon={<FolderKanban className="h-[17px] w-[17px]" strokeWidth={1.75} />}
          label="Projects"
        />

        {projectId ? (
          <>
            <p className="px-3 pt-5 pb-1.5 text-[10.5px] font-mono uppercase tracking-widest text-text-inverse-muted">
              This Project
            </p>
            <SidebarLink
              href={`/projects/${projectId}`}
              active={pathname === `/projects/${projectId}`}
              icon={<LayoutGrid className="h-[17px] w-[17px]" strokeWidth={1.75} />}
              label="Overview"
            />
            {modules.map((m) => (
              <SidebarLink
                key={m.slug}
                href={`/projects/${projectId}/${m.slug}`}
                active={pathname.startsWith(`/projects/${projectId}/${m.slug}`)}
                icon={<m.icon className="h-[17px] w-[17px]" strokeWidth={1.75} />}
                label={m.shortName}
                index={m.id}
              />
            ))}
          </>
        ) : (
          <p className="px-3 pt-5 pb-1.5 text-[10.5px] font-mono uppercase tracking-widest text-text-inverse-muted/60">
            Select a project to see its modules
          </p>
        )}
      </nav>

      <div className="px-4 py-3.5 border-t border-ink-border/70 flex items-center gap-2 text-[11px] text-text-inverse-muted font-mono">
        <Radio className="h-3.5 w-3.5 text-signal-green" strokeWidth={2} />
        <span>Project Intelligence Layer &mdash; Active</span>
      </div>
    </aside>
  );
}

function SidebarLink({
  href,
  active,
  icon,
  label,
  index,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  index?: number;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] transition-colors ${
        active
          ? "bg-white/10 text-white font-medium"
          : "text-text-inverse-muted hover:bg-white/5 hover:text-text-inverse"
      }`}
    >
      {index !== undefined && (
        <span className="w-4 text-[10.5px] font-mono text-text-inverse-muted/80 tabular-nums">
          {String(index).padStart(2, "0")}
        </span>
      )}
      {icon}
      <span className="truncate">{label}</span>
    </Link>
  );
}
