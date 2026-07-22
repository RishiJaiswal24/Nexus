import { redirect } from "next/navigation";
import { SEED_PROJECT_ID } from "@/lib/project-data";

// Superseded by /projects/[projectId]/schedule-risk (now wraps multiple
// named schedules — Master/Civil/Mechanical/... — instead of one flat
// activity list; see redesign doc §4). Kept as a redirect so old links resolve.
export default function LegacyScheduleRiskRedirect() {
  redirect(`/projects/${SEED_PROJECT_ID}/schedule-risk`);
}
