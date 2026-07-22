import { NextRequest, NextResponse } from "next/server";
import { listTests, seedIfEmpty } from "@/lib/server/commissioning-store";
import { generateAsCommissionedSummary } from "@/lib/commissioning-engine";
import { SEED_PROJECT_ID } from "@/lib/project-data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId") ?? SEED_PROJECT_ID;
  await seedIfEmpty(undefined, projectId);
  const tests = await listTests(projectId);
  const projectName = request.nextUrl.searchParams.get("projectName") ?? undefined;
  const generatedBy = request.nextUrl.searchParams.get("generatedBy") ?? undefined;
  const text = generateAsCommissionedSummary(
    tests,
    projectName ? { projectName, generatedBy } : { projectName: "Meridian Data Center \u2014 Phase 2", generatedBy }
  );
  return NextResponse.json({ text });
}
