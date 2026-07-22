import { NextRequest, NextResponse } from "next/server";
import { getBlob, putBlob } from "@/lib/server/document-store";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/documents/[id]/blob">) {
  const { id } = await ctx.params;
  const blob = await getBlob(id);
  if (!blob) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(blob.buffer), {
    headers: {
      "Content-Type": blob.mimeType,
      "Content-Length": String(blob.buffer.byteLength),
    },
  });
}

/** Body is the raw file bytes (see client-side putBlob in lib/ingestion/db.ts,
 * which POSTs the File directly rather than multipart-wrapping it). */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/documents/[id]/blob">) {
  const { id } = await ctx.params;
  const mimeType = req.headers.get("content-type") || "application/octet-stream";
  const arrayBuffer = await req.arrayBuffer();
  await putBlob(id, Buffer.from(arrayBuffer), mimeType);
  return NextResponse.json({ ok: true });
}
