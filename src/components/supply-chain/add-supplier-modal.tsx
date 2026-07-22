"use client";

import { useState } from "react";
import { X, Loader2, Plus } from "lucide-react";
import {
  SupplierTier,
  FinancialRisk,
  SupplierCapacity,
  SupplierRecord,
  supplierTiers,
  financialRiskLevels,
} from "@/lib/supply-chain-data";
import { CreateSupplierInput } from "@/lib/server/supply-chain-store";

const capacityLevels: SupplierCapacity[] = ["Low", "Medium", "High"];

export default function AddSupplierModal({
  suppliers,
  onClose,
  onCreate,
}: {
  suppliers: SupplierRecord[];
  onClose: () => void;
  onCreate: (input: CreateSupplierInput) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [tier, setTier] = useState<SupplierTier>("Tier 1");
  const [category, setCategory] = useState("");
  const [region, setRegion] = useState("");
  const [onTimeRate, setOnTimeRate] = useState(90);
  const [singleSource, setSingleSource] = useState(false);
  const [financialRisk, setFinancialRisk] = useState<FinancialRisk>("Low");
  const [notes, setNotes] = useState("");
  const [approvedVendor, setApprovedVendor] = useState(false);
  const [leadTimeWeeks, setLeadTimeWeeks] = useState(4);
  const [capacity, setCapacity] = useState<SupplierCapacity>("Medium");
  const [parentSupplierId, setParentSupplierId] = useState("");
  const [suppliesToSupplierId, setSuppliesToSupplierId] = useState("");
  const [component, setComponent] = useState("");
  const [dependencyNote, setDependencyNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputClass =
    "w-full rounded-md border border-paper-border bg-paper-card px-3 py-2 text-[13px] placeholder:text-text-muted focus:border-accent/50 outline-none transition-colors";
  const labelClass = "font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1 block";

  async function handleSubmit() {
    if (!name.trim() || !category.trim() || !region.trim()) {
      setError("Name, category, and region are required.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        tier,
        category: category.trim(),
        region: region.trim(),
        onTimeRate,
        singleSource,
        financialRisk,
        notes: notes.trim() || undefined,
        approvedVendor,
        leadTimeWeeks,
        capacity,
        parentSupplierId: parentSupplierId || undefined,
        suppliesToSupplierId: suppliesToSupplierId || undefined,
        component: component.trim() || undefined,
        dependencyNote: dependencyNote.trim() || undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 py-8" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg border border-paper-border bg-paper-card shadow-xl flex flex-col max-h-full"
      >
        <div className="flex items-center justify-between border-b border-paper-border px-5 py-3.5 shrink-0">
          <h3 className="font-display font-semibold text-[13.5px] text-text-primary">Add supplier</h3>
          <button onClick={onClose} aria-label="Close" className="h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-paper">
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-3.5">
          <div>
            <label className={labelClass}>Supplier name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Trane Commercial" className={inputClass} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Category</label>
              <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Mechanical equipment" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Region</label>
              <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="US Southeast" className={inputClass} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Tier</label>
              <select value={tier} onChange={(e) => setTier(e.target.value as SupplierTier)} className={inputClass}>
                {supplierTiers.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Financial risk</label>
              <select value={financialRisk} onChange={(e) => setFinancialRisk(e.target.value as FinancialRisk)} className={inputClass}>
                {financialRiskLevels.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className={labelClass}>Historical on-time rate (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={onTimeRate}
                onChange={(e) => setOnTimeRate(Number(e.target.value))}
                className={inputClass}
              />
            </div>
            <label className="flex items-center gap-2 pb-2 text-[12.5px] text-text-primary">
              <input type="checkbox" checked={singleSource} onChange={(e) => setSingleSource(e.target.checked)} className="accent-accent" />
              Single source (no alternate)
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Lead time (weeks)</label>
              <input
                type="number"
                min={1}
                value={leadTimeWeeks}
                onChange={(e) => setLeadTimeWeeks(Number(e.target.value))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Available capacity</label>
              <select value={capacity} onChange={(e) => setCapacity(e.target.value as SupplierCapacity)} className={inputClass}>
                {capacityLevels.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 pb-2 text-[12.5px] text-text-primary">
              <input
                type="checkbox"
                checked={approvedVendor}
                onChange={(e) => setApprovedVendor(e.target.checked)}
                className="accent-accent"
              />
              Approved vendor
            </label>
          </div>

          <div className="border-t border-paper-border pt-3.5">
            <p className={labelClass}>Multi-tier supply chain (optional)</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Supplies through (parent)</label>
                <select value={parentSupplierId} onChange={(e) => setParentSupplierId(e.target.value)} className={inputClass}>
                  <option value="">None</option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Supplies into (downstream)</label>
                <select
                  value={suppliesToSupplierId}
                  onChange={(e) => setSuppliesToSupplierId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">None</option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-3">
              <label className={labelClass}>Component / sub-assembly</label>
              <input
                value={component}
                onChange={(e) => setComponent(e.target.value)}
                placeholder="e.g. Control panel wiring harness"
                className={inputClass}
              />
            </div>
            <div className="mt-3">
              <label className={labelClass}>Dependency note</label>
              <input
                value={dependencyNote}
                onChange={(e) => setDependencyNote(e.target.value)}
                placeholder="e.g. Sole fabricator of this sub-assembly"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Notes (optional)</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputClass} />
          </div>

          {error && <p className="text-[12px] text-signal-red">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-paper-border px-5 py-3.5 shrink-0">
          <button onClick={onClose} className="rounded-md border border-paper-border px-3 py-2 text-[12.5px] font-medium text-text-primary hover:border-accent/40 transition-colors">
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
            Add supplier
          </button>
        </div>
      </div>
    </div>
  );
}
