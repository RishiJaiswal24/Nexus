import { NextRequest, NextResponse } from "next/server";
import { getSettings, updateSettings } from "@/lib/server/schedule-store";
import { CalendarType } from "@/lib/schedule-data";

export const runtime = "nodejs";

const CALENDARS: CalendarType[] = ["7-day", "5-day", "6-day"];

export async function GET() {
  return NextResponse.json({ settings: await getSettings() });
}

export async function PUT(request: NextRequest) {
  let body: {
    projectStartIso?: string;
    targetCompletionIso?: string | null;
    calendar?: CalendarType;
    workingDays?: number[];
    siteLat?: number | null;
    siteLon?: number | null;
    siteLabel?: string | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.projectStartIso && !/^\d{4}-\d{2}-\d{2}$/.test(body.projectStartIso)) {
    return NextResponse.json({ error: "`projectStartIso` must be an ISO date (yyyy-mm-dd)" }, { status: 400 });
  }
  if (body.targetCompletionIso && !/^\d{4}-\d{2}-\d{2}$/.test(body.targetCompletionIso)) {
    return NextResponse.json({ error: "`targetCompletionIso` must be an ISO date (yyyy-mm-dd)" }, { status: 400 });
  }
  if (body.calendar && !CALENDARS.includes(body.calendar)) {
    return NextResponse.json({ error: `\`calendar\` must be one of: ${CALENDARS.join(", ")}` }, { status: 400 });
  }
  if (body.workingDays && (!Array.isArray(body.workingDays) || body.workingDays.some((d) => d < 0 || d > 6))) {
    return NextResponse.json({ error: "`workingDays` must be an array of integers 0-6" }, { status: 400 });
  }
  if (body.siteLat != null && (body.siteLat < -90 || body.siteLat > 90)) {
    return NextResponse.json({ error: "`siteLat` must be between -90 and 90" }, { status: 400 });
  }
  if (body.siteLon != null && (body.siteLon < -180 || body.siteLon > 180)) {
    return NextResponse.json({ error: "`siteLon` must be between -180 and 180" }, { status: 400 });
  }

  const settings = await updateSettings(body);
  return NextResponse.json({ settings });
}
