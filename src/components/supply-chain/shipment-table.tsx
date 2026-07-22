import { ShipmentRiskAssessment } from "@/lib/supply-chain-engine";
import { shipmentStatusStyle, riskLevelStyle } from "@/lib/supply-chain-style";

export default function ShipmentTable({
  risks,
  selectedId,
  onSelect,
}: {
  risks: ShipmentRiskAssessment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="w-full max-w-[540px] border-r border-paper-border">
      <table className="w-full text-left">
        <thead className="sticky top-0 bg-paper-card border-b border-paper-border">
          <tr>
            <th className="px-4 py-2 font-mono text-[10px] uppercase tracking-wide text-text-muted font-medium">
              Item
            </th>
            <th className="px-3 py-2 font-mono text-[10px] uppercase tracking-wide text-text-muted font-medium">
              Status
            </th>
            <th className="px-3 py-2 font-mono text-[10px] uppercase tracking-wide text-text-muted font-medium">
              Risk
            </th>
          </tr>
        </thead>
        <tbody>
          {risks.map((r) => {
            const s = r.shipment;
            const selected = s.id === selectedId;
            return (
              <tr
                key={s.id}
                onClick={() => onSelect(s.id)}
                className={`cursor-pointer border-b border-paper-border transition-colors ${
                  selected ? "bg-accent-soft" : "hover:bg-paper"
                }`}
              >
                <td className="px-4 py-2.5">
                  <p className="text-[12.5px] font-medium text-text-primary leading-tight">{s.itemName}</p>
                  <p className="mt-0.5 font-mono text-[10.5px] text-text-muted">
                    {s.id} · {s.supplierName}
                  </p>
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-medium ${shipmentStatusStyle[s.status]}`}
                  >
                    {s.status}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-medium ${riskLevelStyle[r.riskLevel]}`}
                  >
                    {r.riskLevel}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
