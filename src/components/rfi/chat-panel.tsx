"use client";

import { useState } from "react";
import { ArrowUp, Sparkles, Loader2 } from "lucide-react";
import { ChatMessage, suggestedQuestions, SourceDoc } from "@/lib/rfi-data";
import { KbDocument } from "@/lib/ingestion-data";
import { toSourceDocs, synthesizeAnswer } from "@/lib/rfi-engine";
import { retrieveHybrid } from "@/lib/vector-search";
import CitationChip from "./citation-chip";

async function getGroundedAnswer(
  query: string,
  sources: SourceDoc[]
): Promise<{ text: string; usedLlm: boolean }> {
  if (sources.length === 0) {
    return { text: synthesizeAnswer(query, []).text, usedLlm: false };
  }
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        sources: sources.map((s) => ({
          title: s.title,
          docType: s.docType,
          page: s.page,
          snippet: s.fullText ?? s.snippet,
        })),
      }),
    });
    const data = await res.json();
    if (!res.ok || typeof data.text !== "string") {
      throw new Error(data?.error ?? `Chat request failed (${res.status})`);
    }
    return { text: data.text, usedLlm: true };
  } catch (err) {
    // Backend LLM unavailable (no GEMINI_API_KEY, network error, a non-2xx
    // from Gemini, etc.) — fall back to the deterministic template so the
    // module still answers. Module 6 #22/#23: this used to swallow `err`
    // entirely, so the real cause never reached the console and couldn't
    // be diagnosed. Log it, and surface it in the fallback text when we
    // have a specific reason rather than always showing the same generic
    // "check GEMINI_API_KEY" line even when the key is fine and something
    // else (bad model name, non-2xx, network) is the actual cause.
    console.error("Grounded answer request failed, falling back to indexed passages:", err);
    const reason = err instanceof Error && err.message ? err.message : "unknown error";
    return {
      text: `Grounded LLM answering is unavailable right now (${reason}) — showing the closest indexed passages instead.`,
      usedLlm: false,
    };
  }
}

function renderWithCitations(
  text: string,
  citedSourceIds: string[] | undefined,
  activeSourceId: string | null,
  onCite: (id: string) => void
) {
  if (!citedSourceIds || citedSourceIds.length === 0) return text;
  const parts = text.split(/(\[\d+\])/g);
  return parts.map((part, i) => {
    const match = part.match(/^\[(\d+)\]$/);
    if (match) {
      const idx = parseInt(match[1], 10);
      const sourceId = citedSourceIds[idx - 1];
      if (!sourceId) return part;
      return (
        <CitationChip
          key={i}
          index={idx}
          active={activeSourceId === sourceId}
          onClick={() => onCite(sourceId)}
        />
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export default function ChatPanel({
  messages,
  setMessages,
  documents,
  activeSourceId,
  setActiveSourceId,
}: {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  documents: KbDocument[];
  activeSourceId: string | null;
  setActiveSourceId: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);

  async function send(text: string) {
    if (!text.trim() || thinking) return;
    const userMsg: ChatMessage = {
      id: `u-${crypto.randomUUID()}`,
      role: "user",
      text,
      timestamp: "Just now",
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft("");
    setThinking(true);

    try {
      // Real vector similarity search against embedded chunks (falls back
      // to keyword matching for any chunk that isn't embedded yet).
      const { results } = await retrieveHybrid(text, documents, 3);
      const sources = toSourceDocs(results);

      // Real Gemini call, grounded on exactly those retrieved passages.
      const { text: answerText, usedLlm } = await getGroundedAnswer(text, sources);
      const citedSourceIds = usedLlm ? sources.map((s) => s.id) : [];

      const replyMsg: ChatMessage = {
        id: `a-${crypto.randomUUID()}`,
        role: "assistant",
        text: answerText,
        citedSourceIds,
        sources,
        timestamp: "Just now",
      };
      setMessages((prev) => [...prev, replyMsg]);
      if (sources[0]) setActiveSourceId(sources[0].id);
    } finally {
      setThinking(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col min-w-0">
      <div className="flex-1 px-6 py-6 space-y-5">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[80%] rounded-lg px-4 py-3 text-[13.5px] leading-relaxed ${
                m.role === "user"
                  ? "bg-accent text-white rounded-br-sm"
                  : "bg-paper-card border border-paper-border text-text-primary rounded-bl-sm"
              }`}
            >
              {m.role === "assistant" && (
                <div className="flex items-center gap-1.5 mb-1.5 text-accent">
                  <Sparkles className="h-3 w-3" strokeWidth={2} />
                  <span className="font-mono text-[10px] uppercase tracking-wide">
                    Grounded answer
                  </span>
                </div>
              )}
              <p>
                {renderWithCitations(
                  m.text,
                  m.citedSourceIds,
                  activeSourceId,
                  setActiveSourceId
                )}
              </p>
              <p
                className={`mt-1.5 text-[10.5px] font-mono ${
                  m.role === "user" ? "text-white/70" : "text-text-muted"
                }`}
              >
                {m.timestamp}
              </p>
            </div>
          </div>
        ))}
        {thinking && (
          <div className="flex justify-start">
            <div className="max-w-[80%] rounded-lg rounded-bl-sm border border-paper-border bg-paper-card px-4 py-3">
              <div className="flex items-center gap-1.5 text-text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                <span className="text-[12px]">Retrieving from knowledge base&hellip;</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-paper-border px-6 py-4">
        <div className="flex flex-wrap gap-2 mb-3">
          {suggestedQuestions.map((q) => (
            <button
              key={q}
              onClick={() => send(q)}
              disabled={thinking}
              className="text-[12px] px-3 py-1.5 rounded-full border border-paper-border bg-paper-card text-text-muted hover:border-accent/40 hover:text-accent transition-colors disabled:opacity-40"
            >
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
          className="flex items-center gap-2"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask about specs, submittals, RFIs, or contract terms..."
            className="flex-1 rounded-md border border-paper-border bg-paper px-3.5 py-2.5 text-[13.5px] placeholder:text-text-muted focus:bg-white transition-colors"
          />
          <button
            type="submit"
            aria-label="Send"
            className="h-9 w-9 shrink-0 flex items-center justify-center rounded-md bg-accent text-white hover:bg-accent/90 transition-colors disabled:opacity-40"
            disabled={!draft.trim() || thinking}
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2} />
          </button>
        </form>
        <p className="mt-2 text-[11px] text-text-muted">
          Grounded against {documents.length} indexed document
          {documents.length === 1 ? "" : "s"} from Module 1 &mdash; upload more
          there to expand what this can answer.
        </p>
      </div>
    </div>
  );
}
