"use client";

import { useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ArrowUp, Bot, Loader2, Sparkles } from "lucide-react";
import type { CopilotSource } from "@/lib/server/gemini";

interface CopilotMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  sources?: CopilotSource[];
  llmUnavailable?: boolean;
}

const suggestedQuestions = [
  "What procurement packages are delayed?",
  "Which NCRs block commissioning?",
  "Which shipment affects the critical path?",
  "What's the overall project risk right now?",
];

const domainStyle: Record<CopilotSource["domain"], string> = {
  Compliance: "text-signal-red bg-signal-red-soft",
  Schedule: "text-signal-amber bg-signal-amber-soft",
  "Supply Chain": "text-accent bg-accent-soft",
  Commissioning: "text-signal-green bg-signal-green-soft",
  RFI: "text-text-primary bg-paper-border/60",
  Documents: "text-text-primary bg-paper-border/60",
};

export default function CopilotPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function ask(query: string) {
    if (!query.trim() || busy) return;
    const userMsg: CopilotMessage = { id: `u-${Date.now()}`, role: "user", text: query };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, query }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.ok ? data.text : `Something went wrong: ${data?.error ?? "unknown error"}`,
          sources: data.sources,
          llmUnavailable: data.llmUnavailable,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: "Couldn't reach the Copilot service. Try again in a moment." },
      ]);
    } finally {
      setBusy(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-1px)]">
      <div className="border-b border-paper-border bg-paper-card px-6 pt-4 pb-4">
        <Link
          href={`/projects/${projectId}`}
          className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-accent transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
          Project Overview
        </Link>
        <div className="mt-2">
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">AI Copilot</p>
          <h1 className="font-display font-semibold text-[20px] text-text-primary tracking-tight leading-snug">
            Ask Across Every Module
          </h1>
          <p className="mt-1 text-[12.5px] text-text-muted max-w-2xl">
            Reasons over Compliance, Schedule, Supply Chain, Commissioning, and RFIs together — a question that
            spans modules gets one connected answer, not six separate ones.
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5 max-w-3xl w-full mx-auto">
        {messages.length === 0 && (
          <div className="mt-6">
            <div className="flex items-start gap-2.5 mb-5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-white shrink-0">
                <Bot className="h-3.5 w-3.5" strokeWidth={1.75} />
              </span>
              <p className="text-[13px] text-text-primary leading-relaxed pt-0.5">
                Ask me anything about this project. I&rsquo;ll pull the relevant records from whichever modules
                the question touches.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestedQuestions.map((q) => (
                <button
                  key={q}
                  onClick={() => ask(q)}
                  className="rounded-full border border-paper-border px-3 py-1.5 text-[12px] text-text-muted hover:border-accent/40 hover:text-accent transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-5">
          {messages.map((m) => (
            <div key={m.id} className="flex items-start gap-2.5">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-md shrink-0 ${
                  m.role === "user" ? "bg-paper-border text-text-primary" : "bg-ink text-white"
                }`}
              >
                {m.role === "user" ? (
                  <span className="text-[11px] font-medium">You</span>
                ) : (
                  <Bot className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[13px] text-text-primary leading-relaxed whitespace-pre-wrap">{m.text}</p>
                {m.llmUnavailable && (
                  <p className="mt-1 text-[11px] text-text-muted italic">LLM answering not configured — showing gathered records only.</p>
                )}
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {m.sources.map((s) => (
                      <Link
                        key={s.index}
                        href={s.href}
                        title={s.detail}
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-mono ${domainStyle[s.domain]}`}
                      >
                        [{s.index}] {s.domain}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2.5 text-text-muted">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-white shrink-0">
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
              </span>
              <span className="text-[12.5px]">Checking Compliance, Schedule, Supply Chain, Commissioning, RFIs…</span>
            </div>
          )}
        </div>
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-paper-border bg-paper-card px-6 py-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="max-w-3xl mx-auto flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Sparkles className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" strokeWidth={1.75} />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask across the project…"
              className="w-full rounded-md border border-paper-border bg-white pl-9 pr-3 py-2.5 text-[13.5px] focus:border-accent/50 outline-none transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="rounded-md bg-accent p-2.5 text-white hover:bg-accent/90 transition-colors disabled:opacity-50"
            aria-label="Send"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2} />
          </button>
        </form>
      </div>
    </div>
  );
}
