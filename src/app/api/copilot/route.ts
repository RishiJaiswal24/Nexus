import { NextRequest, NextResponse } from "next/server";
import { gatherCopilotContext } from "@/lib/server/copilot-orchestrator";
import { generateCopilotAnswer } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";

export const runtime = "nodejs";

interface CopilotRequestBody {
  projectId?: string;
  query?: string;
}

export async function POST(request: NextRequest) {
  let body: CopilotRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const projectId = body.projectId?.trim();
  const query = body.query?.trim();
  if (!projectId || !query) {
    return NextResponse.json({ error: "`projectId` and `query` are required" }, { status: 400 });
  }

  const sources = await gatherCopilotContext(projectId, query);

  try {
    const text = await generateCopilotAnswer(query, sources);
    return NextResponse.json({ text, sources });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      // Still return the gathered records so the orchestration itself is
      // visible/usable even without an LLM key configured — the person
      // can read the sources directly instead of getting nothing back.
      return NextResponse.json({
        text:
          sources.length > 0
            ? "LLM answering isn't configured right now, but here's what I found across the project that's relevant — see the sources below."
            : "LLM answering isn't configured right now, and I didn't find any matching records either.",
        sources,
        llmUnavailable: true,
      });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Copilot generation failed", sources },
      { status: 502 }
    );
  }
}
