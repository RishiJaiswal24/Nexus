import { NextRequest, NextResponse } from "next/server";
import { getAllDocuments, getDocumentsByProject, putDocument, clearAll } from "@/lib/server/document-store";
import { KbDocument } from "@/lib/ingestion-data";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get("projectId");
  const records = projectId ? await getDocumentsByProject(projectId) : await getAllDocuments();
  return NextResponse.json({ records });
}

/** Upserts one document's metadata (id-keyed). Used by the ingestion
 * pipeline once extraction/chunking/embedding finish client-side. */
export async function POST(req: NextRequest) {
  let doc: KbDocument;
  try {
    doc = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!doc?.id) {
    return NextResponse.json({ error: "Document must include an id" }, { status: 400 });
  }
  await putDocument(doc);
  return NextResponse.json({ record: doc });
}

/** Clears every document and blob — used by the ingestion page's "clear all" action. */
export async function DELETE() {
  await clearAll();
  return NextResponse.json({ ok: true });
}
