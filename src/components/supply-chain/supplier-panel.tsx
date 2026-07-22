"use client";

import { Trash2, ShieldAlert } from "lucide-react";
import { SupplierRiskAssessment } from "@/lib/supply-chain-engine";
import { riskLevelStyle, supplierTierStyle, financialRiskStyle } from "@/lib/supply-chain-style";

export default function SupplierPanel({
  risks,
  onDelete,
}: {
  risks: SupplierRiskAssessment[];
  onDelete: (id: string) => void;
}) {
  if (risks.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <ShieldAlert className="h-7 w-7 text-text-muted mb-3" strokeWidth={1.5} />
        <p className="text-[14px] font-medium text-text-primary">No suppliers in the registry yet</p>
        <p className="mt-1.5 max-w-sm text-[12.5px] text-text-muted leading-relaxed">
          Add suppliers to start scoring sourcing risk across tiers, on-time performance, and
          financial health.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 px-6 py-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {risks.map((r) => {
          const s = r.supplier;
          return (
            <div key={s.id} className="rounded-lg border border-paper-border bg-paper-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display font-semibold text-[13.5px] text-text-primary">{s.name}</p>
                  <p className="mt-0.5 text-[11.5px] text-text-muted">
                    {s.category} · {s.region}
                  </p>
                </div>
                <button
                  onClick={() => onDelete(s.id)}
                  aria-label="Remove supplier"
                  className="h-6 w-6 flex items-center justify-center rounded text-text-muted hover:bg-signal-red-soft hover:text-signal-red transition-colors shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${supplierTierStyle[s.tier]}`}>
                  {s.tier}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${riskLevelStyle[r.riskLevel]}`}>
                  {r.riskLevel} risk
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${financialRiskStyle[s.financialRisk]}`}>
                  {s.financialRisk} financial risk
                </span>
                {s.singleSource && (
                  <span className="rounded-full px-2 py-0.5 text-[10.5px] font-medium bg-signal-red-soft text-signal-red">
                    Single source
                  </span>
                )}
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                    s.approvedVendor ? "bg-signal-green-soft text-signal-green" : "bg-paper text-text-muted"
                  }`}
                >
                  {s.approvedVendor ? "Approved vendor" : "Not yet approved"}
                </span>
                <span className="rounded-full px-2 py-0.5 text-[10.5px] font-medium bg-paper text-text-muted">
                  {s.leadTimeWeeks}wk lead · {s.capacity} capacity
                </span>
              </div>

              {(s.component || s.dependencyNote) && (
                <p className="mt-2 text-[11px] text-text-muted leading-relaxed">
                  {s.component && <span className="font-medium text-text-primary">{s.component}</span>}
                  {s.component && s.dependencyNote && " — "}
                  {s.dependencyNote}
                </p>
              )}

              <div className="mt-3 flex items-center justify-between text-[11.5px]">
                <span className="text-text-muted">On-time delivery</span>
                <span className="font-mono text-text-primary">{s.onTimeRate}%</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-paper overflow-hidden">
                <div
                  className={`h-full ${s.onTimeRate < 70 ? "bg-signal-red" : s.onTimeRate < 85 ? "bg-signal-amber" : "bg-signal-green"}`}
                  style={{ width: `${s.onTimeRate}%` }}
                />
              </div>

              <ul className="mt-3 space-y-1">
                {r.riskFactors.map((f, i) => (
                  <li key={i} className="text-[11.5px] text-text-muted leading-relaxed flex gap-1.5">
                    <span>·</span>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
