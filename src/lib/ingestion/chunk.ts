import { Chunk } from "@/lib/ingestion-data";

const TARGET_TOKENS = 220;
const MAX_TOKENS = 340;

// Rough token estimate without pulling in a tokenizer: ~0.75 words/token
// for typical English construction spec / commercial prose.
function estimateTokens(str: string): number {
  const words = str.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 0.75));
}

function looksLikeHeading(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 90) return false;
  if (/^\d{1,2}(\.\d{1,2}){0,2}\s+[A-Z]/.test(trimmed)) return true; // "2.3 Grounding Conductors"
  if (/^(SHEET|SECTION|PART|ITEM|DIVISION)\b/i.test(trimmed)) return true;
  if (/^[A-Z][A-Z\s/&-]{4,60}$/.test(trimmed)) return true; // ALL CAPS heading
  return false;
}

export function chunkText(text: string, docNamePrefix: string): Chunk[] {
  const clean = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
  if (!clean) return [];

  const lines = clean.split(/\n+/).map((l) => l.trim()).filter(Boolean);

  const raw: { heading: string; text: string }[] = [];
  let currentHeading = "Excerpt";
  let buffer: string[] = [];

  const flush = () => {
    const bodyText = buffer.join(" ").trim();
    if (bodyText) raw.push({ heading: currentHeading, text: bodyText });
    buffer = [];
  };

  for (const line of lines) {
    if (looksLikeHeading(line)) {
      flush();
      currentHeading = line.slice(0, 80);
      continue;
    }
    buffer.push(line);
    const runningTokens = estimateTokens(buffer.join(" "));
    if (runningTokens >= TARGET_TOKENS) {
      flush();
    }
  }
  flush();

  // Safety valve: if a single "chunk" is still oversized (e.g. one giant
  // paragraph with no headings), split it further on sentence boundaries.
  const pieces: { heading: string; text: string }[] = [];
  for (const r of raw) {
    if (estimateTokens(r.text) <= MAX_TOKENS) {
      pieces.push(r);
      continue;
    }
    const sentences = r.text.split(/(?<=[.!?])\s+/);
    let sub: string[] = [];
    for (const s of sentences) {
      sub.push(s);
      if (estimateTokens(sub.join(" ")) >= TARGET_TOKENS) {
        pieces.push({ heading: r.heading, text: sub.join(" ") });
        sub = [];
      }
    }
    if (sub.length) pieces.push({ heading: r.heading, text: sub.join(" ") });
  }

  return pieces.map((p, i) => ({

    id: `${docNamePrefix}-c${i + 1}`,

    heading: p.heading,

    tokens: estimateTokens(p.text),

    characterCount: p.text.length,

    pageStart: i + 1,

    pageEnd: i + 1,

    preview:
        p.text.length > 220
            ? `${p.text.slice(0,220).trim()}...`
            : p.text,

    text: p.text,

  }));
}
