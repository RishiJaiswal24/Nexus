import { redirect } from "next/navigation";
import { SEED_PROJECT_ID } from "@/lib/project-data";

// Superseded by /projects/[projectId]/rfi-intelligence — RFIs now
// reference a drawing/spec/equipment/vendor/area instead of existing as
// freestanding text (see redesign doc §4). Kept as a redirect so old
// links resolve.
export default function LegacyRfiRedirect() {
  redirect(`/projects/${SEED_PROJECT_ID}/rfi-intelligence`);
}
