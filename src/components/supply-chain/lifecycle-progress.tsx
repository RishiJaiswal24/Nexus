import { ShipmentRecord, shipmentStatusProgress } from "@/lib/supply-chain-data";

/**
 * Shows how far a shipment has moved through its ordered -> delivered lifecycle.
 *
 * IMPORTANT: this is derived purely from the shipment's status field (Ordered,
 * In Fabrication, In Transit, ...). There is no GPS, carrier telemetry, or
 * coordinate data behind it — it is a lifecycle-stage indicator, not a map or
 * geospatial route. Labels here must never imply real-time location tracking.
 */
export default function LifecycleProgress({ shipment }: { shipment: ShipmentRecord }) {
  const progress = shipment.status === "Delivered" ? 1 : shipmentStatusProgress[shipment.status];
  const pct = Math.round(progress * 100);
  const cx = 12 + progress * 276;

  return (
    <div className="rounded-lg border border-paper-border bg-paper p-4">
      <svg viewBox="0 0 300 60" className="w-full h-auto">
        <line x1="12" y1="30" x2="288" y2="30" stroke="var(--paper-border)" strokeWidth="3" strokeLinecap="round" />
        <line
          x1="12"
          y1="30"
          x2={cx}
          y2="30"
          stroke={shipment.status === "Delayed" ? "var(--signal-red)" : "var(--accent)"}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="12" cy="30" r="5" fill="var(--text-primary)" />
        <circle cx="288" cy="30" r="5" fill="var(--paper-border)" stroke="var(--text-muted)" strokeWidth="1.5" />
        <circle
          cx={cx}
          cy="30"
          r="6.5"
          fill={shipment.status === "Delayed" ? "var(--signal-red)" : "var(--accent)"}
          stroke="white"
          strokeWidth="2"
        />
        <text x="12" y="52" fontSize="9.5" fill="var(--text-muted)" fontFamily="var(--font-mono)">
          Ordered
        </text>
        <text x="288" y="52" fontSize="9.5" fill="var(--text-muted)" textAnchor="end" fontFamily="var(--font-mono)">
          Delivered
        </text>
      </svg>
      <div className="mt-2 flex items-center justify-between text-[11.5px]">
        <span className="text-text-primary font-medium truncate max-w-[45%]">{shipment.originLocation}</span>
        <span className="font-mono text-[10.5px] text-text-muted">{pct}% · lifecycle stage</span>
        <span className="text-text-primary font-medium truncate max-w-[45%] text-right">
          {shipment.destinationLocation}
        </span>
      </div>
      <p className="mt-1.5 text-[10px] text-text-muted leading-snug">
        Derived from status ({shipment.status}), not live GPS or carrier location — there is no
        geospatial tracking behind this bar.
      </p>
    </div>
  );
}
