import { NextRequest, NextResponse } from "next/server";
import { generateAlternativeSupplierPlan } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";
import { listSuppliers } from "@/lib/server/supply-chain-store";
import { rankAlternativeSuppliers } from "@/lib/supply-chain-engine";

export const runtime = "nodejs";

interface AlternativeRequestBody {
  itemName: string;
  category: string;
  supplierName: string;
  supplierId?: string | null;
  originRegion?: string;
  singleSource: boolean;
  riskLevel: "Low" | "Medium" | "High" | "Critical";
  riskScore: number;
  riskFactors: string[];
  originLocation: string;
  destinationLocation: string;
  estimatedArrival: string;
  requiredOnSiteDate?: string;
}

export async function POST(request: NextRequest) {
  let body: AlternativeRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.itemName || !body.supplierName) {
    return NextResponse.json(
      { error: "`itemName` and `supplierName` are required" },
      { status: 400 }
    );
  }

  // Module 4 fix #27: actually filter and rank real suppliers from the
  // registry for this category before asking the model to explain them.
  const allSuppliers = await listSuppliers();
  const ranked = rankAlternativeSuppliers(body.category ?? "", body.supplierId ?? null, allSuppliers, {
    region: body.originRegion,
  });

  const candidates = ranked.map((c) => ({
    name: c.supplier.name,
    region: c.supplier.region,
    matchScore: c.matchScore,
    matchReasons: c.matchReasons,
    onTimeRate: c.supplier.onTimeRate,
    leadTimeWeeks: c.supplier.leadTimeWeeks,
    capacity: c.supplier.capacity,
    approvedVendor: c.supplier.approvedVendor,
  }));

  try {
    const text = await generateAlternativeSupplierPlan({ ...body, candidates });
    return NextResponse.json({ text, candidates });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message, candidates }, { status: 503 });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Alternative-supplier plan generation failed",
        candidates,
      },
      { status: 502 }
    );
  }
}
