import { CommissioningTestStatus } from "@/lib/commissioning-data";

export const commissioningStatusStyle: Record<CommissioningTestStatus, string> = {
  Pending: "bg-paper text-text-muted",
  Pass: "bg-signal-green-soft text-signal-green",
  Fail: "bg-signal-red-soft text-signal-red",
  Retest: "bg-signal-amber-soft text-signal-amber",
};
