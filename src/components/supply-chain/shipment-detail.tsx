"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, Loader2, PackageSearch, Trash2, Radio, GaugeCircle, AlertTriangle, Boxes } from "lucide-react";
import {
  ShipmentRiskAssessment,
  deterministicAlternativeSupplierPlan,
  rankAlternativeSuppliers,
  AlternativeSupplierCandidate,
} from "@/lib/supply-chain-engine";
import { shipmentStatusStyle, riskLevelStyle } from "@/lib/supply-chain-style";
import { ShipmentStatus, shipmentStatusOrder, SupplierRecord } from "@/lib/supply-chain-data";
import { CpmActivity } from "@/lib/schedule-engine";
import LifecycleProgress from "@/components/supply-chain/lifecycle-progress";
import ShipmentMap from "@/components/supply-chain/shipment-map";
import { TrackingSnapshot } from "@/lib/tracking-providers";

export default function ShipmentDetail({
  risk,
  supplier,
  suppliers,
  linkedActivity = null,
  onStatusChange,
  onDelete,
}: {
  risk: ShipmentRiskAssessment | null;
  supplier: SupplierRecord | null;
  suppliers: SupplierRecord[];
  linkedActivity?: CpmActivity | null;
  onStatusChange: (id: string, status: ShipmentStatus) => void;
  onDelete: (id: string) => void;
}) {
  const [plan, setPlan] = useState<string | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [tracking, setTracking] = useState<{ id: string; snapshot: TrackingSnapshot } | null>(null);
  const shipmentId = risk?.shipment.id;
  // Module 4 fix #15 — risk factors / schedule linkage / alternate suppliers /
  // sourcing recommendation were all stacked in one long column, burying the
  // important parts behind heavy scrolling. Splitting into tabs keeps the
  // always-relevant identity/status/map up top and lets the rest be reached
  // in one click instead of N scrolls.
  const [tab, setTab] = useState<"risk" | "sourcing">("risk");
  // Reset tab/plan when a different shipment is selected. Doing this during
  // render (guarded by comparing against the last-seen id) instead of in a
  // useEffect avoids the extra cascading render an effect-based setState
  // would trigger.
  const [prevShipmentId, setPrevShipmentId] = useState<string | undefined>(shipmentId);
  if (shipmentId !== prevShipmentId) {
    setPrevShipmentId(shipmentId);
    setTab("risk");
    setPlan(null);
  }

  useEffect(() => {
    if (!shipmentId) return;
    let cancelled = false;
    fetch(`/api/supply-chain/shipments/${shipmentId}/tracking`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.snapshot) setTracking({ id: shipmentId, snapshot: data.snapshot });
      })
      .catch(() => {
        // Tracking source is supplementary — fine if it doesn't load.
      });
    return () => {
      cancelled = true;
    };
  }, [shipmentId]);

  const currentTracking = tracking && tracking.id === shipmentId ? tracking.snapshot : null;

  if (!risk) {
    return (
      <div className="flex-1 flex items-center justify-center text-text-muted text-[13px] min-h-[420px]">
        <div className="flex flex-col items-center gap-2">
          <PackageSearch className="h-6 w-6" strokeWidth={1.5} />
          Select a shipment to see its risk breakdown
        </div>
      </div>
    );
  }

  const s = risk.shipment;
  const currentRisk = risk;

  // Module 4 fix #27 — rank real alternate suppliers from the registry so
  // the detail panel can show them even before the AI explanation is requested.
  const candidates: AlternativeSupplierCandidate[] = rankAlternativeSuppliers(
    s.category,
    s.supplierId,
    suppliers,
    { region: supplier?.region }
  );

  async function handleGeneratePlan() {
    setLoadingPlan(true);
    setPlan(null);
    try {
      const res = await fetch("/api/supply-chain/alternative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: s.itemName,
          category: s.category,
          supplierName: s.supplierName,
          supplierId: s.supplierId,
          originRegion: supplier?.region,
          singleSource: supplier?.singleSource ?? false,
          riskLevel: currentRisk.riskLevel,
          riskScore: currentRisk.riskScore,
          riskFactors: currentRisk.riskFactors,
          originLocation: s.originLocation,
          destinationLocation: s.destinationLocation,
          estimatedArrival: s.estimatedArrival,
          requiredOnSiteDate: currentRisk.requiredOnSiteDateUsed ?? undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.text) {
        setPlan(data.text);
      } else {
        setPlan(deterministicAlternativeSupplierPlan(currentRisk, supplier, candidates));
      }
    } catch {
      setPlan(deterministicAlternativeSupplierPlan(currentRisk, supplier, candidates));
    } finally {
      setLoadingPlan(false);
    }
  }

  return (
    <div className="flex-1 px-6 py-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] text-text-muted">{s.id}</p>
          <h2 className="font-display font-semibold text-[16.5px] text-text-primary mt-0.5">{s.itemName}</h2>
          <p className="text-[12.5px] text-text-muted mt-0.5">
            {s.category} · {s.supplierName}
          </p>
        </div>
        <button
          onClick={() => onDelete(s.id)}
          aria-label="Delete shipment"
          className="h-7 w-7 flex items-center justify-center rounded text-text-muted hover:bg-signal-red-soft hover:text-signal-red transition-colors shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-medium ${riskLevelStyle[risk.riskLevel]}`}>
          {risk.riskLevel} risk · {risk.riskScore}/100
        </span>
        <select
          value={s.status}
          onChange={(e) => onStatusChange(s.id, e.target.value as ShipmentStatus)}
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium border-0 outline-none cursor-pointer ${shipmentStatusStyle[s.status]}`}
        >
          {shipmentStatusOrder.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 space-y-3">
        <ShipmentMap shipment={s} />
        <LifecycleProgress shipment={s} />
      </div>

      {currentTracking && (
        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-paper-border bg-paper px-2.5 py-1.5 text-[11px] text-text-muted">
          <Radio className="h-3 w-3" strokeWidth={1.75} />
          {currentTracking.sourceLabel}
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Field label="PO number" value={s.poNumber || "\u2014"} />
        <Field label="Carrier" value={s.carrier || "\u2014"} />
        <Field label="Order date" value={s.orderDate} />
        <Field label="Estimated arrival" value={s.estimatedArrival} />
        <Field label="Quoted lead time" value={`${s.quotedLeadTimeWeeks} wk`} />
        <Field
          label={
            risk.requiredOnSiteDateSource === "linked-activity"
              ? "Required on site (from linked activity)"
              : "Required on site"
          }
          value={risk.requiredOnSiteDateUsed || "\u2014"}
        />
        <Field label="Tracking ref." value={s.trackingRef || "\u2014"} />
        <Field
          label="Buffer vs. required date"
          value={
            risk.bufferDays === null
              ? "\u2014"
              : risk.bufferDays < 0
              ? `${-risk.bufferDays}d late`
              : `${risk.bufferDays}d buffer`
          }
          accent={risk.bufferDays !== null && risk.bufferDays < 0 ? "text-signal-red" : undefined}
        />
      </div>

      {/* Module 4 fix #15 — tabbed below the fold so risk factors, schedule
          linkage, alternate suppliers, and the sourcing recommendation are
          each one click away instead of stacked behind heavy scrolling. */}
      <div className="mt-5 border-b border-paper-border flex items-center gap-1">
        <TabButton active={tab === "risk"} onClick={() => setTab("risk")} icon={AlertTriangle}>
          Risk &amp; schedule
          {risk.feedsCriticalPath && <TabDot color="bg-signal-red" />}
        </TabButton>
        <TabButton active={tab === "sourcing"} onClick={() => setTab("sourcing")} icon={Boxes}>
          Alternate sourcing
          {candidates.length > 0 && (
            <span className="ml-1 font-mono text-[10px] text-text-muted">({candidates.length})</span>
          )}
        </TabButton>
      </div>

      {tab === "risk" && (
        <div className="mt-4">
          {risk.feedsCriticalPath && (
            <div className="mb-3 rounded-md border border-signal-red/30 bg-signal-red-soft px-3 py-2 text-[12px] text-signal-red">
              Feeds a critical-path schedule activity — a delay here pushes project finish.
            </div>
          )}

          {linkedActivity && (
            <Link
              href="/modules/schedule-risk"
              className="mb-3 flex items-start gap-2 rounded-md border border-signal-amber/30 bg-signal-amber-soft/40 px-3 py-2 text-[12px] text-text-primary hover:border-signal-amber/60 transition-colors"
            >
              <GaugeCircle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-signal-amber" strokeWidth={1.75} />
              <span>
                Linked schedule activity: <span className="font-medium">{linkedActivity.name}</span>
                {linkedActivity.isCritical ? " (critical path)" : ""}
              </span>
            </Link>
          )}

          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-2">Risk factors</p>
          <ul className="space-y-1.5">
            {risk.riskFactors.map((f, i) => (
              <li key={i} className="text-[12.5px] text-text-primary leading-relaxed flex gap-2">
                <span className="text-text-muted">·</span>
                {f}
              </li>
            ))}
          </ul>

          {s.lastUpdateNote && (
            <div className="mt-4">
              <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-1">Last update</p>
              <p className="text-[12.5px] text-text-primary leading-relaxed">{s.lastUpdateNote}</p>
            </div>
          )}
        </div>
      )}

      {tab === "sourcing" && (
        <div className="mt-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wide text-text-muted mb-2">
            Alternate suppliers on file ({candidates.length})
          </p>
          {candidates.length > 0 ? (
            <ul className="space-y-2 mb-4">
              {candidates.map((c) => (
                <li key={c.supplier.id} className="rounded-md border border-paper-border bg-paper px-3 py-2 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-text-primary">{c.supplier.name}</span>
                    <span className="font-mono text-text-muted">match {c.matchScore}/100</span>
                  </div>
                  <p className="mt-0.5 text-text-muted">
                    {c.supplier.region} · {c.supplier.onTimeRate}% on-time · {c.supplier.leadTimeWeeks}wk lead ·{" "}
                    {c.supplier.capacity} capacity{c.supplier.approvedVendor ? " · approved vendor" : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-4 text-[12px] text-text-muted">
              No compatible alternate is on file for &ldquo;{s.category}&rdquo; yet — add one to the supplier
              registry to see ranked candidates here.
            </p>
          )}
          <button
            onClick={handleGeneratePlan}
            disabled={loadingPlan}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors disabled:opacity-50"
          >
            {loadingPlan ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            Explain alternative-sourcing recommendation
          </button>
          {plan && (
            <div className="mt-3 rounded-md border border-paper-border bg-paper p-3.5 text-[12.5px] text-text-primary leading-relaxed whitespace-pre-wrap">
              {plan}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof AlertTriangle;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium border-b-2 -mb-px transition-colors ${
        active
          ? "border-ink text-text-primary"
          : "border-transparent text-text-muted hover:text-text-primary"
      }`}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
      {children}
    </button>
  );
}

function TabDot({ color }: { color: string }) {
  return <span className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full ${color}`} />;
}

function Field({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">{label}</p>
      <p className={`mt-0.5 text-[12.5px] ${accent ?? "text-text-primary"}`}>{value}</p>
    </div>
  );
}
