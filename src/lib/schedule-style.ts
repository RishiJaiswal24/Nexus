import { RiskLevel, RiskLogStatus } from "@/lib/schedule-data";

export const riskLevelStyle: Record<RiskLevel, string> = {
  Critical: "bg-signal-red-soft text-signal-red",
  High: "bg-signal-amber-soft text-signal-amber",
  Medium: "bg-accent-soft text-accent",
  Low: "bg-signal-green-soft text-signal-green",
};

export const riskLogStatusStyle: Record<RiskLogStatus, string> = {
  Open: "bg-signal-red-soft text-signal-red",
  Mitigating: "bg-signal-amber-soft text-signal-amber",
  Resolved: "bg-signal-green-soft text-signal-green",
  Accepted: "bg-paper text-text-muted",
};

export const categoryDotColor: Record<string, string> = {
  Design: "bg-accent",
  Procurement: "bg-signal-amber",
  Construction: "bg-signal-green",
  Testing: "bg-signal-red",
  Commissioning: "bg-text-muted",
};
