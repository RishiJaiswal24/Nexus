import { ShipmentStatus, RiskLevel, FinancialRisk, SupplierTier } from "@/lib/supply-chain-data";

export const shipmentStatusStyle: Record<ShipmentStatus, string> = {
  Ordered: "bg-paper text-text-muted",
  "In Fabrication": "bg-accent-soft text-accent",
  "In Transit": "bg-signal-amber-soft text-signal-amber",
  "Customs Hold": "bg-signal-amber-soft text-signal-amber",
  Delivered: "bg-signal-green-soft text-signal-green",
  Delayed: "bg-signal-red-soft text-signal-red",
};

export const riskLevelStyle: Record<RiskLevel, string> = {
  Critical: "bg-signal-red-soft text-signal-red",
  High: "bg-signal-amber-soft text-signal-amber",
  Medium: "bg-accent-soft text-accent",
  Low: "bg-signal-green-soft text-signal-green",
};

export const financialRiskStyle: Record<FinancialRisk, string> = {
  High: "bg-signal-red-soft text-signal-red",
  Medium: "bg-signal-amber-soft text-signal-amber",
  Low: "bg-signal-green-soft text-signal-green",
};

export const supplierTierStyle: Record<SupplierTier, string> = {
  "Tier 1": "bg-accent-soft text-accent",
  "Tier 2": "bg-paper text-text-muted",
  "Tier 3": "bg-paper text-text-muted",
};
