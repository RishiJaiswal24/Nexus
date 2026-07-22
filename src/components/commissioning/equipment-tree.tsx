"use client";

import { Boxes, Cpu, LayoutList } from "lucide-react";
import type { EquipmentNode } from "@/lib/project-data";
import type { CommissioningTestItem } from "@/lib/commissioning-data";

export type TreeSelection = { kind: "all" } | { kind: "subsystem"; id: string } | { kind: "equipment"; id: string };

function countTestsFor(items: CommissioningTestItem[], nodes: EquipmentNode[], node: EquipmentNode): number {
  if (node.kind === "Equipment") {
    return items.filter((i) => i.equipmentId === node.id).length;
  }
  const childIds = nodes.filter((n) => n.parentId === node.id).map((n) => n.id);
  return items.filter((i) => i.subsystemId === node.id || (i.equipmentId && childIds.includes(i.equipmentId))).length;
}

export default function EquipmentTree({
  nodes,
  items,
  selection,
  onSelect,
}: {
  nodes: EquipmentNode[];
  items: CommissioningTestItem[];
  selection: TreeSelection;
  onSelect: (s: TreeSelection) => void;
}) {
  const subsystems = nodes.filter((n) => n.kind === "Subsystem");
  const crossSystemCount = items.filter((i) => !i.equipmentId && !i.subsystemId).length;

  return (
    <div className="w-64 shrink-0 border-r border-paper-border bg-paper-card overflow-y-auto">
      <p className="px-4 pt-4 pb-2 text-[10.5px] font-mono uppercase tracking-widest text-text-muted">
        Subsystems &amp; Equipment
      </p>
      <button
        onClick={() => onSelect({ kind: "all" })}
        className={`flex w-full items-center gap-2 px-4 py-2 text-[12.5px] transition-colors ${
          selection.kind === "all" ? "bg-accent-soft text-accent font-medium" : "text-text-primary hover:bg-paper"
        }`}
      >
        <LayoutList className="h-[15px] w-[15px] shrink-0" strokeWidth={1.75} />
        All Tests
        <span className="ml-auto font-mono text-[11px] text-text-muted">{items.length}</span>
      </button>

      {subsystems.map((sub) => {
        const children = nodes.filter((n) => n.parentId === sub.id);
        const selected = selection.kind === "subsystem" && selection.id === sub.id;
        return (
          <div key={sub.id}>
            <button
              onClick={() => onSelect({ kind: "subsystem", id: sub.id })}
              className={`flex w-full items-center gap-2 px-4 py-2 text-[12.5px] transition-colors ${
                selected ? "bg-accent-soft text-accent font-medium" : "text-text-primary hover:bg-paper"
              }`}
            >
              <Boxes className="h-[15px] w-[15px] shrink-0" strokeWidth={1.75} />
              <span className="truncate">{sub.name}</span>
              <span className="ml-auto font-mono text-[11px] text-text-muted">{countTestsFor(items, nodes, sub)}</span>
            </button>
            {children.map((eq) => {
              const eqSelected = selection.kind === "equipment" && selection.id === eq.id;
              const count = countTestsFor(items, nodes, eq);
              return (
                <button
                  key={eq.id}
                  onClick={() => onSelect({ kind: "equipment", id: eq.id })}
                  className={`flex w-full items-center gap-2 pl-9 pr-4 py-1.5 text-[12px] transition-colors ${
                    eqSelected ? "bg-accent-soft text-accent font-medium" : "text-text-muted hover:bg-paper hover:text-text-primary"
                  }`}
                >
                  <Cpu className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{eq.name}</span>
                  {count > 0 && <span className="ml-auto font-mono text-[10.5px]">{count}</span>}
                </button>
              );
            })}
          </div>
        );
      })}

      {crossSystemCount > 0 && (
        <p className="px-4 pt-3 pb-4 text-[11px] text-text-muted leading-snug">
          {crossSystemCount} test{crossSystemCount === 1 ? "" : "s"} span the whole system (e.g. full IST) and
          aren&rsquo;t tied to one piece of equipment — see All Tests.
        </p>
      )}
    </div>
  );
}
