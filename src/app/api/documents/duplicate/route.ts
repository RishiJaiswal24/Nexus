import { NextRequest, NextResponse } from "next/server";
import { findDuplicateDocument } from "@/lib/server/document-store";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get("hash");
  if (!hash) return NextResponse.json({ record: null });
  const record = await findDuplicateDocument(hash);
  return NextResponse.json({ record });
}
