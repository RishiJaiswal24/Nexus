"use client";

import { useState } from "react";
import { X, Loader2, Plus } from "lucide-react";
import { ShipmentStatus, shipmentStatusOrder, SupplierRecord } from "@/lib/supply-chain-data";
import { CreateShipmentInput } from "@/lib/server/supply-chain-store";
import { KbDocument } from "@/lib/ingestion-data";
import { ScheduleActivity } from "@/lib/schedule-data";

export default function AddShipmentModal({
  suppliers,
  documents,
  activities,
  onClose,
  onCreate,
}: {
  suppliers: SupplierRecord[];
  documents: KbDocument[];
  activities: ScheduleActivity[];
  onClose: () => void;
  onCreate: (input: CreateShipmentInput) => Promise<void>;
}) {
  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [poNumber, setPoNumber] = useState("");
  const [status, setStatus] = useState<ShipmentStatus>("Ordered");
  const [originLocation, setOriginLocation] = useState("");
  const [destinationLocation, setDestinationLocation] = useState("");
  const [quotedLeadTimeWeeks, setQuotedLeadTimeWeeks] = useState(4);
  const [estimatedArrival, setEstimatedArrival] = useState("");
  const [requiredOnSiteDate, setRequiredOnSiteDate] = useState("");
  const [carrier, setCarrier] = useState("");
  const [trackingRef, setTrackingRef] = useState("");
  const [linkedDocId, setLinkedDocId] = useState("");
  const [linkedActivityId, setLinkedActivityId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputClass =
    "w-full rounded-md border border-paper-border bg-paper-card px-3 py-2 text-[13px] placeholder:text-text-muted focus:border-accent/50 outline-none transition-colors";
  const labelClass = "font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1 block";

  async function handleSubmit() {
    if (!itemName.trim() || !category.trim() || !originLocation.trim() || !destinationLocation.trim()) {
      setError("Item, category, origin, and destination are required.");
      return;
    }
    if (!supplierId && !supplierName.trim()) {
      setError("Choose a supplier, or type a supplier name.");
      return;
    }
    if (!estimatedArrival) {
      setError("Estimated arrival date is required.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onCreate({
        itemName: itemName.trim(),
        category: category.trim(),
        supplierId: supplierId || null,
        supplierName: supplierName.trim(),
        poNumber: poNumber.trim() || undefined,
        status,
        originLocation: originLocation.trim(),
        destinationLocation: destinationLocation.trim(),
        quotedLeadTimeWeeks,
        estimatedArrival,
        requiredOnSiteDate: requiredOnSiteDate || undefined,
        carrier: carrier.trim() || undefined,
        trackingRef: trackingRef.trim() || undefined,
        linkedDocId: linkedDocId || undefined,
        linkedActivityId: linkedActivityId || undefined,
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
          <h3 className="font-display font-semibold text-[13.5px] text-text-primary">Add shipment</h3>
          <button onClick={onClose} aria-label="Close" className="h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-paper">
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-3.5">
          <div>
            <label className={labelClass}>Item / equipment name</label>
            <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="e.g. Air-cooled chiller, 400T" className={inputClass} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Category</label>
              <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Mechanical equipment" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>PO number (optional)</label>
              <input value={poNumber} onChange={(e) => setPoNumber(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div>
            <label className={labelClass}>Supplier</label>
            {suppliers.length > 0 ? (
              <select
                value={supplierId}
                onChange={(e) => {
                  setSupplierId(e.target.value);
                  const sup = suppliers.find((s) => s.id === e.target.value);
                  if (sup) setSupplierName(sup.name);
                }}
                className={inputClass}
              >
                <option value="">Type a name instead ↓</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : null}
            {!supplierId && (
              <input
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Supplier name"
                className={`${inputClass} mt-2`}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Origin</label>
              <input value={originLocation} onChange={(e) => setOriginLocation(e.target.value)} placeholder="Shanghai, CN" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Destination</label>
              <input
                value={destinationLocation}
                onChange={(e) => setDestinationLocation(e.target.value)}
                placeholder="Site laydown yard"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as ShipmentStatus)} className={inputClass}>
                {shipmentStatusOrder.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Quoted lead time (weeks)</label>
              <input
                type="number"
                min={1}
                value={quotedLeadTimeWeeks}
                onChange={(e) => setQuotedLeadTimeWeeks(Number(e.target.value))}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Estimated arrival</label>
              <input type="date" value={estimatedArrival} onChange={(e) => setEstimatedArrival(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Required on site (optional)</label>
              <input type="date" value={requiredOnSiteDate} onChange={(e) => setRequiredOnSiteDate(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Carrier (optional)</label>
              <input value={carrier} onChange={(e) => setCarrier(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Tracking ref. (optional)</label>
              <input value={trackingRef} onChange={(e) => setTrackingRef(e.target.value)} className={inputClass} />
            </div>
          </div>

          {activities.length > 0 && (
            <div>
              <label className={labelClass}>Feeds schedule activity (optional)</label>
              <select value={linkedActivityId} onChange={(e) => setLinkedActivityId(e.target.value)} className={inputClass}>
                <option value="">None</option>
                {activities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} — {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {documents.length > 0 && (
            <div>
              <label className={labelClass}>Linked document (optional)</label>
              <select value={linkedDocId} onChange={(e) => setLinkedDocId(e.target.value)} className={inputClass}>
                <option value="">None</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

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
            Add shipment
          </button>
        </div>
      </div>
    </div>
  );
}
