import { NextRequest, NextResponse } from "next/server";
import { listTests, seedIfEmpty } from "@/lib/server/commissioning-store";
import { SEED_PROJECT_ID } from "@/lib/project-data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId") ?? SEED_PROJECT_ID;
  await seedIfEmpty(undefined, projectId);
  return NextResponse.json({ records: await listTests(projectId) });
}
