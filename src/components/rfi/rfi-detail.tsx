"use client";

import { useState } from "react";
import Link from "next/link";
import { GitCompareArrows, FilePenLine, X, ShieldAlert, GaugeCircle, Truck, Link2, Pencil } from "lucide-react";
import { RfiRecord, SimilarRfi } from "@/lib/rfi-data";
import { CrossLinkMatch } from "@/lib/cross-link";
import { DeviationRecord } from "@/lib/compliance-data";
import { ScheduleActivity } from "@/lib/schedule-data";
import { ShipmentRecord } from "@/lib/supply-chain-data";
import { KbDocument } from "@/lib/ingestion-data";
import type { EquipmentNode } from "@/lib/project-data";
import type { SupplierRecord } from "@/lib/supply-chain-data";

export interface RfiReferencePatch {
  drawingDocId?: string;
  specDocId?: string;
  equipmentId?: string;
  vendorId?: string;
  area?: string;
}

export default function RfiDetail({
  record,
  similar,
  projectId,
  documents = [],
  equipmentNodes = [],
  suppliers = [],
  onClose,
  onDraftResponse,
  onUpdateReferences,
  linkedDeviations = [],
  linkedActivities = [],
  linkedShipments = [],
}: {
  record: RfiRecord | null;
  similar: SimilarRfi[];
  projectId: string;
  documents?: KbDocument[];
  equipmentNodes?: EquipmentNode[];
  suppliers?: SupplierRecord[];
  onClose: () => void;
  onDraftResponse: () => void;
  onUpdateReferences?: (id: string, patch: RfiReferencePatch) => void;
  linkedDeviations?: CrossLinkMatch<DeviationRecord>[];
  linkedActivities?: CrossLinkMatch<ScheduleActivity>[];
  linkedShipments?: CrossLinkMatch<ShipmentRecord>[];
}) {
  if (!record) {
    return (
      <aside className="hidden lg:flex w-[26rem] xl:w-[30rem] shrink-0 flex-col border-l border-paper-border bg-paper items-center justify-center px-6 text-center min-h-[420px]">
        <GitCompareArrows className="h-6 w-6 text-text-muted mb-2" strokeWidth={1.5} />
        <p className="text-[12.5px] text-text-muted leading-relaxed">
          Select an RFI to see similar past RFIs and a suggested resolution.
        </p>
      </aside>
    );
  }

  return (
    <aside className="hidden lg:flex w-[26rem] xl:w-[30rem] shrink-0 flex-col border-l border-paper-border bg-paper">
      <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] text-text-muted">{record.id}</p>
          <h3 className="mt-0.5 font-display font-semibold text-[13.5px] text-text-primary leading-snug">
            {record.title}
          </h3>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="shrink-0 h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-paper-card"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>

      <div className="px-5 pb-3 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-text-muted">
        <span>Cost impact: {record.costImpact}</span>
        <span>Schedule impact: {record.scheduleImpact}</span>
      </div>

      <div className="px-5 pb-3">
        <ReferencesSection
          record={record}
          documents={documents}
          equipmentNodes={equipmentNodes}
          suppliers={suppliers}
          onUpdateReferences={onUpdateReferences}
        />
      </div>

      <div className="flex-1 px-5 pt-2 space-y-2.5 pb-4">
        {(linkedDeviations.length > 0 || linkedActivities.length > 0 || linkedShipments.length > 0) && (
          <div className="space-y-1.5 pb-1">
            <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted">
              Cross-module signals
            </p>
            {linkedDeviations.map((m) => (
              <Link
                key={`dev-${m.record.id}`}
                href={`/projects/${projectId}/compliance`}
                className="flex items-start gap-2 rounded-lg border border-signal-red/30 bg-signal-red-soft/40 p-2.5 hover:border-signal-red/60 transition-colors"
              >
                <ShieldAlert className="h-3.5 w-3.5 mt-0.5 shrink-0 text-signal-red" strokeWidth={1.75} />
                <span className="text-[11.5px] text-text-primary leading-snug">
                  Linked NCR: <span className="font-medium">{m.record.id}</span> &mdash; {m.record.title}
                </span>
              </Link>
            ))}
            {linkedActivities.map((m) => (
              <Link
                key={`act-${m.record.id}`}
                href={`/projects/${projectId}/schedule-risk`}
                className="flex items-start gap-2 rounded-lg border border-signal-amber/30 bg-signal-amber-soft/40 p-2.5 hover:border-signal-amber/60 transition-colors"
              >
                <GaugeCircle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-signal-amber" strokeWidth={1.75} />
                <span className="text-[11.5px] text-text-primary leading-snug">
                  Linked schedule activity: <span className="font-medium">{m.record.name}</span>
                </span>
              </Link>
            ))}
            {linkedShipments.map((m) => (
              <Link
                key={`ship-${m.record.id}`}
                href={`/projects/${projectId}/supply-chain`}
                className="flex items-start gap-2 rounded-lg border border-accent/30 bg-accent-soft/40 p-2.5 hover:border-accent/60 transition-colors"
              >
                <Truck className="h-3.5 w-3.5 mt-0.5 shrink-0 text-accent" strokeWidth={1.75} />
                <span className="text-[11.5px] text-text-primary leading-snug">
                  Linked shipment: <span className="font-medium">{m.record.itemName}</span>
                </span>
              </Link>
            ))}
          </div>
        )}

        <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted">
          Similar RFIs detected
        </p>
        {similar.map((s) => (
          <div
            key={s.id}
            className="rounded-lg border border-paper-border bg-paper-card p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-text-muted">{s.id}</span>
              <span className="font-mono text-[11px] text-signal-green">
                {s.similarity}% match
              </span>
            </div>
            <p className="mt-1 text-[12.5px] font-medium text-text-primary leading-snug">
              {s.title}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">{s.project}</p>
            <p className="mt-1.5 text-[11.5px] text-text-muted leading-snug">
              {s.resolution}
            </p>
          </div>
        ))}
        {similar.length === 0 && (
          <p className="text-[12px] text-text-muted">No close matches on record.</p>
        )}
      </div>

      <div className="px-5 py-4 border-t border-paper-border">
        <button
          onClick={onDraftResponse}
          className="w-full flex items-center justify-center gap-2 rounded-md bg-ink text-white text-[12.5px] font-medium py-2.5 hover:bg-ink/90 transition-colors"
        >
          <FilePenLine className="h-3.5 w-3.5" strokeWidth={1.75} />
          Draft response from precedent
        </button>
      </div>
    </aside>
  );
}

function ReferencesSection({
  record,
  documents,
  equipmentNodes,
  suppliers,
  onUpdateReferences,
}: {
  record: RfiRecord;
  documents: KbDocument[];
  equipmentNodes: EquipmentNode[];
  suppliers: SupplierRecord[];
  onUpdateReferences?: (id: string, patch: RfiReferencePatch) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [drawingDocId, setDrawingDocId] = useState(record.drawingDocId ?? "");
  const [specDocId, setSpecDocId] = useState(record.specDocId ?? "");
  const [equipmentId, setEquipmentId] = useState(record.equipmentId ?? "");
  const [vendorId, setVendorId] = useState(record.vendorId ?? "");
  const [area, setArea] = useState(record.area ?? "");

  const drawingDocs = documents.filter((d) => d.classification === "Drawing" || d.classification === "Shop Drawing");
  const specDocs = documents.filter((d) => d.classification === "Specification");
  const drawing = documents.find((d) => d.id === record.drawingDocId);
  const spec = documents.find((d) => d.id === record.specDocId);
  const equipment = equipmentNodes.find((n) => n.id === record.equipmentId);
  const vendor = suppliers.find((s) => s.id === record.vendorId);

  const hasAnyReference = drawing || spec || equipment || vendor || record.area;

  if (editing) {
    return (
      <div className="rounded-md border border-accent/25 bg-accent-soft/30 p-3 space-y-2">
        <p className="text-[11px] font-mono uppercase tracking-wide text-text-muted">Edit references</p>
        <RefSelect label="Drawing" value={drawingDocId} onChange={setDrawingDocId} options={drawingDocs.map((d) => ({ id: d.id, label: d.name }))} />
        <RefSelect label="Specification" value={specDocId} onChange={setSpecDocId} options={specDocs.map((d) => ({ id: d.id, label: d.name }))} />
        <RefSelect
          label="Equipment"
          value={equipmentId}
          onChange={setEquipmentId}
          options={equipmentNodes.filter((n) => n.kind === "Equipment").map((n) => ({ id: n.id, label: n.name }))}
        />
        <RefSelect label="Vendor" value={vendorId} onChange={setVendorId} options={suppliers.map((s) => ({ id: s.id, label: s.name }))} />
        <label className="block">
          <span className="block mb-1 text-[11px] font-medium text-text-primary">Area</span>
          <input
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="w-full rounded-md border border-paper-border bg-white px-2.5 py-1.5 text-[12px]"
          />
        </label>
        <div className="flex gap-2 pt-1">
          <button
            onClick={() => {
              onUpdateReferences?.(record.id, {
                drawingDocId: drawingDocId || undefined,
                specDocId: specDocId || undefined,
                equipmentId: equipmentId || undefined,
                vendorId: vendorId || undefined,
                area: area || undefined,
              });
              setEditing(false);
            }}
            className="rounded-md bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:bg-accent/90 transition-colors"
          >
            Save
          </button>
          <button
            onClick={() => setEditing(false)}
            className="rounded-md border border-paper-border px-3 py-1.5 text-[12px] text-text-primary hover:bg-paper transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted">References</p>
        {onUpdateReferences && (
          <button
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
          >
            <Pencil className="h-3 w-3" strokeWidth={1.75} />
            Edit
          </button>
        )}
      </div>
      {hasAnyReference ? (
        <div className="flex flex-wrap gap-1.5">
          {drawing && <RefChip label={`Drawing: ${drawing.name}`} />}
          {spec && <RefChip label={`Spec: ${spec.name}`} />}
          {equipment && <RefChip label={`Equipment: ${equipment.name}`} />}
          {vendor && <RefChip label={`Vendor: ${vendor.name}`} />}
          {record.area && <RefChip label={`Area: ${record.area}`} />}
        </div>
      ) : (
        <p className="text-[11.5px] text-text-muted">
          Not linked to a drawing, spec, equipment, or vendor yet.
        </p>
      )}
    </div>
  );
}

function RefChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-text-primary bg-paper-card border border-paper-border">
      <Link2 className="h-3 w-3 text-text-muted" strokeWidth={1.75} />
      {label}
    </span>
  );
}

function RefSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; label: string }[];
}) {
  return (
    <label className="block">
      <span className="block mb-1 text-[11px] font-medium text-text-primary">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-paper-border bg-white px-2.5 py-1.5 text-[12px]"
      >
        <option value="">&mdash;</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
