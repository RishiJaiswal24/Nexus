import { redirect } from "next/navigation";
import { SEED_PROJECT_ID } from "@/lib/project-data";

// Superseded by /projects/[projectId]/ingestion — documents are now
// project-scoped (see redesign doc). This route stays only so old links
// don't 404; it sends people into the seed project's Document Repository.
export default function LegacyIngestionRedirect() {
  redirect(`/projects/${SEED_PROJECT_ID}/ingestion`);
}
