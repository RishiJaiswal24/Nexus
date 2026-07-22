import { redirect } from "next/navigation";
import { SEED_PROJECT_ID } from "@/lib/project-data";

// Superseded by /projects/[projectId]/compliance (the new reference/target
// 4-step flow — see redesign doc). Kept as a redirect so old links resolve.
export default function LegacyComplianceRedirect() {
  redirect(`/projects/${SEED_PROJECT_ID}/compliance`);
}
