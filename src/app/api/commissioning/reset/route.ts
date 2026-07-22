import { NextRequest, NextResponse } from "next/server";
import { resetChecklist } from "@/lib/server/commissioning-store";
import { SEED_PROJECT_ID } from "@/lib/project-data";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId") ?? SEED_PROJECT_ID;
  const records = await resetChecklist(projectId);
  return NextResponse.json({ records });
}
