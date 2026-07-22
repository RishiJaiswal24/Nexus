import { NextRequest, NextResponse } from "next/server";
import {
  listSuppliers,
  createSupplier,
  CreateSupplierInput,
} from "@/lib/server/supply-chain-store";
import { supplierTiers, financialRiskLevels } from "@/lib/supply-chain-data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId") ?? undefined;
  return NextResponse.json({ records: await listSuppliers(projectId) });
}

export async function POST(request: NextRequest) {
  let body: Partial<CreateSupplierInput>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.name || !body.category || !body.region) {
    return NextResponse.json(
      { error: "`name`, `category` and `region` are required" },
      { status: 400 }
    );
  }
  if (!body.tier || !supplierTiers.includes(body.tier)) {
    return NextResponse.json(
      { error: `\`tier\` must be one of: ${supplierTiers.join(", ")}` },
      { status: 400 }
    );
  }
  if (!body.financialRisk || !financialRiskLevels.includes(body.financialRisk)) {
    return NextResponse.json(
      { error: `\`financialRisk\` must be one of: ${financialRiskLevels.join(", ")}` },
      { status: 400 }
    );
  }
  if (typeof body.onTimeRate !== "number" || body.onTimeRate < 0 || body.onTimeRate > 100) {
    return NextResponse.json(
      { error: "`onTimeRate` must be a number between 0 and 100" },
      { status: 400 }
    );
  }
  if (body.leadTimeWeeks !== undefined && (typeof body.leadTimeWeeks !== "number" || body.leadTimeWeeks <= 0)) {
    return NextResponse.json(
      { error: "`leadTimeWeeks` must be a positive number" },
      { status: 400 }
    );
  }
  if (body.capacity && !["Low", "Medium", "High"].includes(body.capacity)) {
    return NextResponse.json(
      { error: "`capacity` must be one of: Low, Medium, High" },
      { status: 400 }
    );
  }

  const record = await createSupplier({
    projectId: body.projectId,
    name: body.name,
    tier: body.tier,
    category: body.category,
    region: body.region,
    onTimeRate: body.onTimeRate,
    singleSource: Boolean(body.singleSource),
    financialRisk: body.financialRisk,
    notes: body.notes,
    approvedVendor: Boolean(body.approvedVendor),
    leadTimeWeeks: body.leadTimeWeeks,
    capacity: body.capacity,
    parentSupplierId: body.parentSupplierId,
    suppliesToSupplierId: body.suppliesToSupplierId,
    component: body.component,
    dependencyNote: body.dependencyNote,
  });

  return NextResponse.json({ record }, { status: 201 });
}
