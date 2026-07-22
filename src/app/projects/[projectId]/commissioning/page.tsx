"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, FileOutput } from "lucide-react";
import { CommissioningTestItem, CommissioningTestStatus } from "@/lib/commissioning-data";
import { computeProgress } from "@/lib/commissioning-engine";
import type { EquipmentNode } from "@/lib/project-data";
import CommissioningSummaryStrip from "@/components/commissioning/commissioning-summary";
import ChecklistTable from "@/components/commissioning/checklist-table";
import TestDetail from "@/components/commissioning/test-detail";
import SummaryModal from "@/components/commissioning/summary-modal";
import EquipmentTree, { TreeSelection } from "@/components/commissioning/equipment-tree";

export default function CommissioningPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [items, setItems] = useState<CommissioningTestItem[]>([]);
  const [nodes, setNodes] = useState<EquipmentNode[]>([]);
  const [selection, setSelection] = useState<TreeSelection>({ kind: "all" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/commissioning/tests?projectId=${projectId}`);
        const data = await res.json();
        if (!cancelled && Array.isArray(data.records)) setItems(data.records);
      } catch {
        // Backend unreachable — checklist stays empty rather than showing stale data.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/equipment`);
        const data = await res.json();
        if (!cancelled && Array.isArray(data.records)) setNodes(data.records);
      } catch {
        // Backend unreachable — tree stays empty; "All Tests" still works.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const visibleItems = useMemo(() => {
    if (selection.kind === "all") return items;
    if (selection.kind === "equipment") return items.filter((i) => i.equipmentId === selection.id);
    // Subsystem: everything tagged with this subsystem directly, plus
    // anything tagged only to one of its equipment children.
    const childIds = nodes.filter((n) => n.parentId === selection.id).map((n) => n.id);
    return items.filter((i) => i.subsystemId === selection.id || (i.equipmentId && childIds.includes(i.equipmentId)));
  }, [items, nodes, selection]);

  const progress = useMemo(() => computeProgress(items), [items]);
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const selectedNode = selected?.equipmentId ? nodes.find((n) => n.id === selected.equipmentId) : undefined;

  async function handleStatusChange(
    id: string,
    status: CommissioningTestStatus,
    meta: { testedBy?: string; notes?: string }
  ) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, status, testedBy: meta.testedBy, notes: meta.notes } : i))
    );
    try {
      const res = await fetch(`/api/commissioning/tests/${id}?projectId=${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, testedBy: meta.testedBy, notes: meta.notes }),
      });
      const data = await res.json();
      if (res.ok && data.record) {
        setItems((prev) => prev.map((i) => (i.id === id ? data.record : i)));
      }
    } catch {
      // Optimistic update stands even if the backend write fails.
    }
  }

  async function handleGenerateSummary() {
    setShowSummary(true);
    setSummaryLoading(true);
    try {
      const res = await fetch(`/api/commissioning/summary?projectId=${projectId}`);
      const data = await res.json();
      setSummaryText(data.text ?? null);
    } catch {
      setSummaryText(null);
    } finally {
      setSummaryLoading(false);
    }
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-paper-border bg-paper-card px-6 pt-4">
        <Link
          href={`/projects/${projectId}`}
          className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-accent transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
          Project Overview
        </Link>

        <div className="mt-2 flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Commissioning</p>
            <h1 className="font-display font-semibold text-[20px] text-text-primary tracking-tight leading-snug">
              Commissioning QA Copilot
            </h1>
            <p className="mt-1 text-[12.5px] text-text-muted max-w-2xl">
              TIA-942 / BICSI-002 Integrated System Testing, organized by subsystem and equipment. Mark each item
              Pass, Fail, or Retest to build the as-commissioned record as you go.
            </p>
          </div>
          <button
            onClick={handleGenerateSummary}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors shrink-0"
          >
            <FileOutput className="h-3.5 w-3.5" strokeWidth={1.75} />
            Generate as-commissioned summary
          </button>
        </div>

        <div className="mt-4">
          <CommissioningSummaryStrip progress={progress} />
        </div>
      </div>

      <div className="flex flex-1">
        <EquipmentTree nodes={nodes} items={items} selection={selection} onSelect={setSelection} />
        <ChecklistTable items={visibleItems} selectedId={selectedId} onSelect={setSelectedId} />
        <TestDetail item={selected} equipmentName={selectedNode?.name} onStatusChange={handleStatusChange} />
      </div>

      {showSummary && (
        <SummaryModal text={summaryText} loading={summaryLoading} onClose={() => setShowSummary(false)} />
      )}
    </div>
  );
}
