import { redirect } from "next/navigation";
import { SEED_PROJECT_ID } from "@/lib/project-data";

// Superseded by /projects/[projectId]/supply-chain — shipments/suppliers
// are now project-scoped (see redesign doc §4). Kept as a redirect so old
// links resolve.
export default function LegacySupplyChainRedirect() {
  redirect(`/projects/${SEED_PROJECT_ID}/supply-chain`);
}
