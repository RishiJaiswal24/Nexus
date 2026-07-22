import { LucideIcon } from "lucide-react";

/**
 * Consistent full-panel empty state, used whenever a module's log/table has
 * zero real records (as opposed to zero records matching a search filter,
 * which stays as inline table text). One visual language across all six
 * modules: icon, one-line title, one-line explanation that it's a real
 * empty state (not a broken fetch), and an optional primary action.
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: { label: string; onClick: () => void; icon?: LucideIcon };
}) {
  const ActionIcon = action?.icon;
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
      <Icon className="h-7 w-7 text-text-muted mb-3" strokeWidth={1.5} />
      <p className="text-[14px] font-medium text-text-primary">{title}</p>
      <p className="mt-1.5 max-w-sm text-[12.5px] text-text-muted leading-relaxed">
        {description}
      </p>
      {action && (
        <button
          onClick={action.onClick}
          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3.5 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors"
        >
          {ActionIcon && <ActionIcon className="h-3.5 w-3.5" strokeWidth={1.75} />}
          {action.label}
        </button>
      )}
    </div>
  );
}
