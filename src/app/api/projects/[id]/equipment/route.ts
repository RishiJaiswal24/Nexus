import { NextRequest, NextResponse } from "next/server";
import { listEquipmentNodes, seedEquipmentNodes, createEquipmentNode } from "@/lib/server/project-store";
import { standardEquipmentTree } from "@/lib/commissioning-data";

export const runtime = "nodejs";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = await params;
  let nodes = await listEquipmentNodes(projectId);
  if (nodes.length === 0) {
    await seedEquipmentNodes(projectId, standardEquipmentTree);
    nodes = await listEquipmentNodes(projectId);
  }
  return NextResponse.json({ records: nodes });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = await params;
  let body: { parentId?: string; tag?: string; name?: string; kind?: "Subsystem" | "Equipment"; area?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body.tag || !body.name || !body.kind) {
    return NextResponse.json({ error: "tag, name, and kind are required" }, { status: 400 });
  }
  const record = await createEquipmentNode({
    projectId,
    parentId: body.parentId,
    tag: body.tag,
    name: body.name,
    kind: body.kind,
    area: body.area,
  });
  return NextResponse.json({ record }, { status: 201 });
}
