import { NextRequest, NextResponse } from "next/server";
import { updateSupplier, deleteSupplier, UpdateSupplierInput } from "@/lib/server/supply-chain-store";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: UpdateSupplierInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const record = await updateSupplier(id, body);
  if (!record) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const deleted = await deleteSupplier(id);
  if (!deleted) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
