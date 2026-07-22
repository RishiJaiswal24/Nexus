"use client";

import { Network } from "lucide-react";
import { SupplierRecord } from "@/lib/supply-chain-data";
import { buildSupplierDependencyForest, SupplierDependencyNode } from "@/lib/supply-chain-engine";

const ROW_HEIGHT = 58;
const NODE_WIDTH = 168;
const H_GAP = 28;

/** Flattens a forest into rows, assigning each node an x/y grid slot for the SVG layout. */
function layout(forest: SupplierDependencyNode[]): {
  positioned: { node: SupplierDependencyNode; x: number; y: number }[];
  edges: { fromX: number; fromY: number; toX: number; toY: number }[];
  width: number;
  height: number;
} {
  const positioned: { node: SupplierDependencyNode; x: number; y: number }[] = [];
  const edges: { fromX: number; fromY: number; toX: number; toY: number }[] = [];
  let nextCol = 0;

  function place(node: SupplierDependencyNode, depth: number): number {
    if (node.children.length === 0) {
      const col = nextCol++;
      positioned.push({ node, x: col, y: depth });
      return col;
    }
    const childCols = node.children.map((c) => place(c, depth + 1));
    const col = childCols.reduce((a, b) => a + b, 0) / childCols.length;
    positioned.push({ node, x: col, y: depth });
    for (const c of node.children) {
      const childPos = positioned.find((p) => p.node === c);
      if (childPos) {
        edges.push({
          fromX: col,
          fromY: depth,
          toX: childPos.x,
          toY: childPos.y,
        });
      }
    }
    return col;
  }

  for (const root of forest) place(root, 0);

  const maxCol = Math.max(0, ...positioned.map((p) => p.x));
  const maxDepth = Math.max(0, ...positioned.map((p) => p.y));
  const width = (maxCol + 1) * (NODE_WIDTH + H_GAP);
  const height = (maxDepth + 1) * ROW_HEIGHT + ROW_HEIGHT;

  return { positioned, edges, width, height };
}

export default function SupplierDependencyGraph({ suppliers }: { suppliers: SupplierRecord[] }) {
  const forest = buildSupplierDependencyForest(suppliers);
  const hasChains = suppliers.some((s) => s.parentSupplierId || s.suppliesToSupplierId);

  if (!hasChains) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <Network className="h-7 w-7 text-text-muted mb-3" strokeWidth={1.5} />
        <p className="text-[14px] font-medium text-text-primary">No supplier chains on file yet</p>
        <p className="mt-1.5 max-w-sm text-[12.5px] text-text-muted leading-relaxed">
          Add a &ldquo;supplies through&rdquo; or &ldquo;supplies into&rdquo; relationship on a supplier
          to see multi-tier dependencies mapped here.
        </p>
      </div>
    );
  }

  const { positioned, edges, width, height } = layout(forest);
  const toPx = (col: number, row: number) => ({
    cx: col * (NODE_WIDTH + H_GAP) + NODE_WIDTH / 2 + 12,
    cy: row * ROW_HEIGHT + 30,
  });

  return (
    <div className="flex-1 overflow-auto px-6 py-5">
      <p className="mb-3 text-[12.5px] text-text-muted">
        Each root is a supplier with no known parent on file. Arrows point from an upstream
        supplier down to the sub-vendor / fabricator that supplies through it.
      </p>
      <svg
        viewBox={`0 0 ${width + 24} ${height + 12}`}
        width={width + 24}
        height={height + 12}
        className="min-w-full"
      >
        {edges.map((e, i) => {
          const from = toPx(e.fromX, e.fromY);
          const to = toPx(e.toX, e.toY);
          const midY = (from.cy + to.cy) / 2;
          return (
            <path
              key={i}
              d={`M ${from.cx} ${from.cy + 20} C ${from.cx} ${midY}, ${to.cx} ${midY}, ${to.cx} ${to.cy - 20}`}
              fill="none"
              stroke="var(--paper-border)"
              strokeWidth="1.5"
            />
          );
        })}
        {positioned.map(({ node, x, y }) => {
          const { cx, cy } = toPx(x, y);
          const s = node.supplier;
          return (
            <g key={s.id} transform={`translate(${cx - NODE_WIDTH / 2}, ${cy - 20})`}>
              <rect
                width={NODE_WIDTH}
                height={40}
                rx={8}
                fill="var(--paper-card)"
                stroke={node.isRoot ? "var(--accent)" : "var(--paper-border)"}
                strokeWidth={node.isRoot ? 1.5 : 1}
              />
              <text x={10} y={16} fontSize="11" fontWeight={600} fill="var(--text-primary)">
                {s.name.length > 22 ? `${s.name.slice(0, 21)}\u2026` : s.name}
              </text>
              <text x={10} y={30} fontSize="9.5" fill="var(--text-muted)" fontFamily="var(--font-mono)">
                {s.component || s.category}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
