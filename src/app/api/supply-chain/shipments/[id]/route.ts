import { NextRequest, NextResponse } from "next/server";
import { updateShipment, deleteShipment, getShipment, UpdateShipmentInput } from "@/lib/server/supply-chain-store";
import { shipmentStatusOrder } from "@/lib/supply-chain-data";
import { eventBus } from "@/lib/server/event-bus";
import { registerEventHandlers } from "@/lib/server/event-handlers";

export const runtime = "nodejs";

registerEventHandlers();

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: UpdateShipmentInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (body.status && !shipmentStatusOrder.includes(body.status)) {
    return NextResponse.json(
      { error: `\`status\` must be one of: ${shipmentStatusOrder.join(", ")}` },
      { status: 400 }
    );
  }

  const before = await getShipment(id);
  const record = await updateShipment(id, body);
  if (!record) return NextResponse.json({ error: "Shipment not found" }, { status: 404 });

  // Only fire on the transition into Delayed, not every PATCH to an
  // already-delayed shipment — otherwise editing unrelated fields on a
  // delayed shipment would keep re-flagging risk and re-blocking tests.
  if (record.status === "Delayed" && before?.status !== "Delayed") {
    eventBus.emitTyped("shipment.delayed", {
      shipmentId: record.id,
      projectId: record.projectId ?? "proj-seed-001",
      itemName: record.itemName,
      equipmentId: record.equipmentId,
      linkedActivityId: record.linkedActivityId,
    });
  } else if (before?.status === "Delayed" && record.status !== "Delayed") {
    eventBus.emitTyped("shipment.resolved", {
      shipmentId: record.id,
      projectId: record.projectId ?? "proj-seed-001",
      equipmentId: record.equipmentId,
    });
  }

  return NextResponse.json({ record });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const deleted = await deleteShipment(id);
  if (!deleted) return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
