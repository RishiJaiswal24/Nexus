import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { importActivities, listActivities, ImportActivityRow } from "@/lib/server/schedule-store";
import { ActivityCategory } from "@/lib/schedule-data";

export const runtime = "nodejs";

const CATEGORIES: ActivityCategory[] = ["Design", "Procurement", "Construction", "Testing", "Commissioning"];

// Accepted header spellings, case/space-insensitive, mapped to our fields.
const HEADER_ALIASES: Record<string, string> = {
  "activity id": "id",
  "id": "id",
  "activity name": "name",
  "name": "name",
  "start": "start",
  "start date": "start",
  "finish": "finish",
  "finish date": "finish",
  "duration": "durationDays",
  "duration (days)": "durationDays",
  "predecessors": "predecessors",
  "% complete": "percentComplete",
  "percent complete": "percentComplete",
  "percentcomplete": "percentComplete",
  "trade": "trade",
  "discipline": "discipline",
  "category": "category",
};

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, " ");
}

function toIsoDate(value: unknown): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") {
    // Excel serial date.
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return undefined;
    return `${String(parsed.y).padStart(4, "0")}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  const str = String(value).trim();
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().slice(0, 10);
}

function parsePredecessors(value: unknown): string[] {
  if (value === null || value === undefined || value === "") return [];
  return String(value)
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

interface ParsedRow {
  row: number;
  data?: ImportActivityRow;
  error?: string;
}

function parseRows(sheetRows: Record<string, unknown>[]): ParsedRow[] {
  return sheetRows.map((raw, i) => {
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      const mapped = HEADER_ALIASES[normalizeHeader(key)];
      if (mapped) normalized[mapped] = value;
    }

    const name = normalized.name ? String(normalized.name).trim() : "";
    if (!name) return { row: i + 2, error: "Missing Activity Name" };

    const durationRaw = normalized.durationDays;
    let durationDays = typeof durationRaw === "number" ? durationRaw : parseFloat(String(durationRaw ?? ""));
    if (!Number.isFinite(durationDays) || durationDays <= 0) {
      // Fall back to deriving duration from Start/Finish if both are present.
      const start = toIsoDate(normalized.start);
      const finish = toIsoDate(normalized.finish);
      if (start && finish) {
        const days = Math.round((new Date(finish).getTime() - new Date(start).getTime()) / (1000 * 60 * 60 * 24));
        durationDays = days > 0 ? days : 1;
      } else {
        return { row: i + 2, error: "Missing or invalid Duration (and no Start/Finish to derive it from)" };
      }
    }

    const categoryRaw = normalized.category ? String(normalized.category).trim() : "";
    const category = (CATEGORIES.find((c) => c.toLowerCase() === categoryRaw.toLowerCase()) ??
      "Construction") as ActivityCategory;

    const percentRaw = normalized.percentComplete;
    let percentComplete =
      typeof percentRaw === "number" ? percentRaw : parseFloat(String(percentRaw ?? "0").replace("%", ""));
    if (!Number.isFinite(percentComplete)) percentComplete = 0;
    percentComplete = Math.min(100, Math.max(0, percentComplete));

    const finishIso = toIsoDate(normalized.finish);
    const startIso = toIsoDate(normalized.start);

    const data: ImportActivityRow = {
      id: normalized.id ? String(normalized.id).trim() : undefined,
      name,
      discipline: normalized.discipline ? String(normalized.discipline).trim() : undefined,
      category,
      durationDays,
      predecessors: parsePredecessors(normalized.predecessors),
      percentComplete,
      trade: normalized.trade ? String(normalized.trade).trim() : undefined,
      actualStartIso: percentComplete > 0 ? startIso : undefined,
      actualFinishIso: percentComplete >= 100 ? finishIso : undefined,
    };
    return { row: i + 2, data };
  });
}

export async function POST(request: NextRequest) {
  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Upload a `file` field (CSV or XLSX)" }, { status: 400 });
  }
  const projectId = (formData?.get("projectId") as string) || undefined;
  const scheduleId = (formData?.get("scheduleId") as string) || undefined;

  const buffer = Buffer.from(await file.arrayBuffer());
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  } catch {
    return NextResponse.json({ error: "Could not parse the file — is it a valid CSV or XLSX?" }, { status: 400 });
  }

  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const sheetRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  if (sheetRows.length === 0) {
    return NextResponse.json({ error: "No rows found in the first sheet" }, { status: 400 });
  }

  const parsed = parseRows(sheetRows);
  const errors = parsed.filter((p) => p.error).map((p) => `Row ${p.row}: ${p.error}`);
  const validRows = parsed.filter((p): p is ParsedRow & { data: ImportActivityRow } => !!p.data).map((p) => p.data);

  const results = await importActivities(validRows, projectId, scheduleId);

  // A predecessor value that doesn't match any known activity ID (its own
  // spreadsheet used a different ID scheme than the "Activity ID" column,
  // referenced an activity that was never imported, or had a typo) was
  // previously dropped silently by the CPM engine — the successor just
  // quietly lost that dependency and started on day one with no warning
  // anywhere. Surface it instead so a scheduler can fix the source file or
  // re-link the predecessor by hand.
  const knownIds = new Set((await listActivities(projectId)).map((a) => a.id));
  const predecessorWarnings: string[] = [];
  for (const { record } of results) {
    const missing = record.predecessors.filter((p) => !knownIds.has(p));
    if (missing.length > 0) {
      predecessorWarnings.push(
        `${record.id} \u2014 ${record.name}: predecessor${missing.length === 1 ? "" : "s"} ${missing
          .map((m) => `"${m}"`)
          .join(", ")} not found among imported or existing activities and ${
          missing.length === 1 ? "was" : "were"
        } ignored. Re-link this dependency manually if it should exist.`
      );
    }
  }

  return NextResponse.json({
    imported: results.filter((r) => r.created).length,
    updated: results.filter((r) => !r.created).length,
    records: results.map((r) => r.record),
    errors,
    warnings: predecessorWarnings,
  });
}
