import { NextRequest, NextResponse } from "next/server";
import { listProjects, createProject } from "@/lib/server/project-store";
import { defaultDisciplines, ContractType, ProjectStatus } from "@/lib/project-data";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ records: await listProjects() });
}

interface CreateProjectBody {
  name?: string;
  code?: string;
  client?: string;
  location?: string;
  contractType?: ContractType;
  status?: ProjectStatus;
  startDateIso?: string;
  targetCompletionIso?: string;
  disciplines?: string[];
  areas?: string[];
}

export async function POST(request: NextRequest) {
  let body: CreateProjectBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.name || !body.code || !body.client) {
    return NextResponse.json({ error: "name, code, and client are required" }, { status: 400 });
  }

  const project = await createProject({
    name: body.name,
    code: body.code,
    client: body.client,
    location: body.location ?? "",
    contractType: body.contractType ?? "EPC",
    status: body.status ?? "Planning",
    startDateIso: body.startDateIso ?? new Date().toISOString().slice(0, 10),
    targetCompletionIso: body.targetCompletionIso,
    disciplines: body.disciplines ?? defaultDisciplines,
    areas: body.areas ?? [],
  });

  return NextResponse.json({ record: project }, { status: 201 });
}
