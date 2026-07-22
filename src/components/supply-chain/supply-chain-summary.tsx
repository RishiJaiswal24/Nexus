import { SupplyChainSummary } from "@/lib/supply-chain-engine";

export default function SupplyChainSummaryStrip({ summary }: { summary: SupplyChainSummary }) {
  const items: { label: string; value: string; accent?: string }[] = [
    { label: "Tracked shipments", value: String(summary.totalShipments) },
    { label: "In transit", value: String(summary.inTransit) },
    {
      label: "Delayed",
      value: String(summary.delayed),
      accent: summary.delayed > 0 ? "text-signal-red" : undefined,
    },
    { label: "Delivered", value: String(summary.delivered) },
    {
      label: "Critical alerts",
      value: String(summary.criticalAlerts),
      accent: summary.criticalAlerts > 0 ? "text-signal-red" : undefined,
    },
    {
      label: "Avg. supplier on-time",
      value: summary.averageSupplierOnTime !== null ? `${summary.averageSupplierOnTime}%` : "\u2014",
    },
  ];

  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-px bg-paper-border rounded-lg overflow-hidden border border-paper-border mb-4">
      {items.map((item) => (
        <div key={item.label} className="bg-paper-card px-3.5 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">{item.label}</p>
          <p className={`mt-1 font-display font-semibold text-[18px] ${item.accent ?? "text-text-primary"}`}>
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}
