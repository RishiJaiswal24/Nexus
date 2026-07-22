import { redirect } from "next/navigation";
import { SEED_PROJECT_ID } from "@/lib/project-data";

// Superseded by /projects/[projectId]/commissioning — the checklist is now
// asset-centric (Project -> Subsystem -> Equipment -> Tests) instead of a
// flat category list; see redesign doc §4. Kept as a redirect so old links resolve.
export default function LegacyCommissioningRedirect() {
  redirect(`/projects/${SEED_PROJECT_ID}/commissioning`);
}
