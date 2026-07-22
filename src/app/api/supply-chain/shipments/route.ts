import { NextRequest, NextResponse } from "next/server";
import {
  listShipments,
  createShipment,
  CreateShipmentInput,
  getSupplier,
} from "@/lib/server/supply-chain-store";
import { shipmentStatusOrder } from "@/lib/supply-chain-data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId") ?? undefined;
  return NextResponse.json({ records: await listShipments(projectId) });
}

export async function POST(request: NextRequest) {
  let body: Partial<CreateShipmentInput>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.itemName || !body.category || !body.originLocation || !body.destinationLocation) {
    return NextResponse.json(
      { error: "`itemName`, `category`, `originLocation` and `destinationLocation` are required" },
      { status: 400 }
    );
  }
  if (!body.estimatedArrival || Number.isNaN(new Date(body.estimatedArrival).getTime())) {
    return NextResponse.json(
      { error: "`estimatedArrival` must be a valid date" },
      { status: 400 }
    );
  }
  if (typeof body.quotedLeadTimeWeeks !== "number" || body.quotedLeadTimeWeeks <= 0) {
    return NextResponse.json(
      { error: "`quotedLeadTimeWeeks` must be a positive number" },
      { status: 400 }
    );
  }
  if (body.status && !shipmentStatusOrder.includes(body.status)) {
    return NextResponse.json(
      { error: `\`status\` must be one of: ${shipmentStatusOrder.join(", ")}` },
      { status: 400 }
    );
  }

  let supplierName = body.supplierName ?? "";
  if (body.supplierId) {
    const supplier = await getSupplier(body.supplierId);
    if (supplier) supplierName = supplier.name;
  }
  if (!supplierName) {
    return NextResponse.json(
      { error: "`supplierName` (or a valid `supplierId`) is required" },
      { status: 400 }
    );
  }

  const record = await createShipment({
    projectId: body.projectId,
    itemName: body.itemName,
    category: body.category,
    supplierId: body.supplierId ?? null,
    supplierName,
    poNumber: body.poNumber,
    packageId: body.packageId,
    equipmentId: body.equipmentId,
    materialCode: body.materialCode,
    linkedDocId: body.linkedDocId,
    linkedActivityId: body.linkedActivityId,
    status: body.status,
    originLocation: body.originLocation,
    destinationLocation: body.destinationLocation,
    orderDate: body.orderDate,
    quotedLeadTimeWeeks: body.quotedLeadTimeWeeks,
    requiredOnSiteDate: body.requiredOnSiteDate,
    estimatedArrival: body.estimatedArrival,
    carrier: body.carrier,
    trackingRef: body.trackingRef,
    lastUpdateNote: body.lastUpdateNote,
  });

  return NextResponse.json({ record }, { status: 201 });
}
