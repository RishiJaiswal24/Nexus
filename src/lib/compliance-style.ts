import { ComplianceStatus, Severity } from "@/lib/compliance-data";

export const statusStyle: Record<ComplianceStatus, string> = {
  Compliant: "bg-signal-green-soft text-signal-green",
  Deviation: "bg-signal-red-soft text-signal-red",
  "Needs Review": "bg-signal-amber-soft text-signal-amber",
  "Not Demonstrated": "bg-accent-soft text-accent",
};

export const severityStyle: Record<Severity, string> = {
  Critical: "bg-signal-red-soft text-signal-red",
  Major: "bg-signal-amber-soft text-signal-amber",
  Minor: "bg-accent-soft text-accent",
  Info: "bg-paper text-text-muted",
};

export const deviationStatusStyle: Record<string, string> = {
  Open: "bg-signal-red-soft text-signal-red",
  "Under Review": "bg-signal-amber-soft text-signal-amber",
  Resolved: "bg-signal-green-soft text-signal-green",
  Closed: "bg-paper text-text-muted",
};
