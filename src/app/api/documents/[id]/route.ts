import { NextRequest, NextResponse } from "next/server";
import { getDocument, deleteDocument } from "@/lib/server/document-store";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  const record = await getDocument(id);
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  await deleteDocument(id);
  return NextResponse.json({ ok: true });
}
