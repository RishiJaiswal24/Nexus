import { ShipmentRecord } from "@/lib/supply-chain-data";
import { geocodeLocation } from "@/lib/geocode";

const W = 300;
const H = 150;

/** Equirectangular projection: plain lat/lng -> SVG x/y. */
function project(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng + 180) / 360) * W;
  const y = ((90 - lat) / 180) * H;
  return { x, y };
}

/**
 * Real geospatial plot of a shipment's origin and destination, projected
 * from lat/lng (see lib/geocode.ts). Unlike LifecycleProgress (which is a
 * status-derived bar with no coordinates behind it), the two points here
 * are genuinely positioned by latitude/longitude — recognized cities use
 * real published coordinates, unrecognized free-text locations fall back
 * to a stable derived point and are labeled "approx." so the distinction
 * is never hidden.
 */
export default function ShipmentMap({ shipment }: { shipment: ShipmentRecord }) {
  const origin = geocodeLocation(shipment.originLocation);
  const dest = geocodeLocation(shipment.destinationLocation);
  const o = project(origin.lat, origin.lng);
  const d = project(dest.lat, dest.lng);

  // Gentle arc between the two points, like a flight-path line.
  const mx = (o.x + d.x) / 2;
  const my = (o.y + d.y) / 2 - Math.min(28, Math.abs(o.x - d.x) / 4 + 8);

  const graticuleLats = [-60, -30, 0, 30, 60];
  const graticuleLngs = [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150];

  return (
    <div className="rounded-lg border border-paper-border bg-paper p-3">
      <div className="flex items-center justify-between mb-1.5">
        <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">
          Shipment map (lat/lng)
        </p>
        <p className="font-mono text-[9.5px] text-text-muted">
          {origin.isApprox || dest.isApprox ? "contains approx. coordinates" : "geocoded"}
        </p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-paper-border/70 bg-paper-card">
        {graticuleLngs.map((lng) => {
          const { x } = project(0, lng);
          return (
            <line key={`lng-${lng}`} x1={x} y1={0} x2={x} y2={H} stroke="var(--paper-border)" strokeWidth="0.5" />
          );
        })}
        {graticuleLats.map((lat) => {
          const { y } = project(lat, 0);
          return (
            <line key={`lat-${lat}`} x1={0} y1={y} x2={W} y2={y} stroke="var(--paper-border)" strokeWidth="0.5" />
          );
        })}
        <line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke="var(--paper-border)" strokeWidth="1" />

        <path
          d={`M ${o.x} ${o.y} Q ${mx} ${my} ${d.x} ${d.y}`}
          fill="none"
          stroke={shipment.status === "Delayed" ? "var(--signal-red)" : "var(--accent)"}
          strokeWidth="1.5"
          strokeDasharray="3 2"
        />

        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text-primary)" />
        <circle
          cx={d.x}
          cy={d.y}
          r="3.5"
          fill={shipment.status === "Delivered" ? "var(--signal-green)" : "var(--accent)"}
        />
      </svg>
      <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-text-muted">
        <span className="truncate max-w-[45%]">
          {shipment.originLocation}
          {origin.isApprox ? " (approx.)" : ""} · {origin.lat.toFixed(1)}, {origin.lng.toFixed(1)}
        </span>
        <span className="truncate max-w-[45%] text-right">
          {shipment.destinationLocation}
          {dest.isApprox ? " (approx.)" : ""} · {dest.lat.toFixed(1)}, {dest.lng.toFixed(1)}
        </span>
      </div>
    </div>
  );
}
