import { NextRequest, NextResponse } from "next/server";
import { getShipment } from "@/lib/server/supply-chain-store";
import { getTrackingSnapshot } from "@/lib/tracking-providers";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const shipment = await getShipment(id);
  if (!shipment) return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
  const snapshot = await getTrackingSnapshot(shipment);
  return NextResponse.json({ snapshot });
}
