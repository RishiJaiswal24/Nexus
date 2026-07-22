import { getGeminiApiKey } from "./env";

// Plain REST calls (no SDK dependency) against the public Gemini API.
// Kept server-only — every function here reads GEMINI_API_KEY, so nothing
// in this file may be imported from a "use client" component.

const API_ROOT = "https://generativelanguage.googleapis.com/v1beta";
const EMBED_MODEL = "gemini-embedding-001";
const EMBED_DIMENSIONS = 768; // Matryoshka-truncated; see /api/embed for rationale.
const CHAT_MODEL = "gemini-3.1-flash-lite";

async function callGemini(path: string, body: unknown): Promise<unknown> {
  const res = await fetch(`${API_ROOT}/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": getGeminiApiKey(),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Gemini API error ${res.status}: ${text.slice(0, 500)}`);
  }
  return res.json();
}

export type EmbedTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

interface BatchEmbedContentsResponse {
  embeddings?: { values?: number[] }[];
}

/**
 * Embeds a batch of texts in a single request via batchEmbedContents.
 * Returns one vector per input, in order (or null for any entry the API
 * didn't return a value for).
 */
export async function embedTexts(
  texts: string[],
  taskType: EmbedTaskType
): Promise<(number[] | null)[]> {
  if (texts.length === 0) return [];

  // The API caps batch size; chunk defensively so a large document doesn't
  // blow past it in one call.
  const BATCH_SIZE = 100;
  const out: (number[] | null)[] = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const slice = texts.slice(i, i + BATCH_SIZE);
    const body = {
      requests: slice.map((text) => ({
        model: `models/${EMBED_MODEL}`,
        content: { parts: [{ text: text.slice(0, 8000) }] },
        taskType,
        outputDimensionality: EMBED_DIMENSIONS,
      })),
    };
    const data = (await callGemini(
      `models/${EMBED_MODEL}:batchEmbedContents`,
      body
    )) as BatchEmbedContentsResponse;
    for (const e of data.embeddings ?? []) {
      out.push(e.values ?? null);
    }
    // Pad in case the API returned fewer entries than requested.
    while (out.length < i + slice.length) out.push(null);
  }

  return out;
}

interface GenerateContentResponse {
  candidates?: {
    content?: { parts?: { text?: string }[] };
  }[];
}

async function generateText(
  systemInstruction: string,
  userText: string,
  temperature = 0.3
): Promise<string> {
  const data = (await callGemini(`models/${CHAT_MODEL}:generateContent`, {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: "user", parts: [{ text: userText }] }],
    generationConfig: { temperature },
  })) as GenerateContentResponse;
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
  if (!text) throw new Error("Gemini returned an empty response.");
  return text.trim();
}

export interface CopilotSource {
  index: number; // 1-based, matches [n] citation markers
  domain: "Compliance" | "Schedule" | "Supply Chain" | "Commissioning" | "RFI" | "Documents";
  title: string;
  detail: string;
  href: string;
}

/**
 * The orchestrator's answer generator: unlike generateGroundedAnswer (one
 * knowledge-base domain), this is instructed to reason over records pulled
 * from any of the six modules and to always say which module/record backs
 * each claim — this is what makes "which shipment affects the critical
 * path" answerable at all, since no single module's engine can join
 * Supply Chain and Schedule data on its own.
 */
export async function generateCopilotAnswer(query: string, sources: CopilotSource[]): Promise<string> {
  if (sources.length === 0) {
    return "I didn't find anything in Compliance, Schedule, Supply Chain, Commissioning, RFIs, or Documents for this project that speaks to that. Try rephrasing, or check that the relevant records exist yet.";
  }

  const context = sources
    .map((s) => `[${s.index}] (${s.domain}) ${s.title}\n${s.detail}`)
    .join("\n\n");

  const system = [
    "You are the project-wide AI Copilot for an EPC (engineering/procurement/construction) platform.",
    "You have been given records pulled from across the project's modules — Compliance, Schedule, Supply Chain, Commissioning, RFIs, and Documents.",
    "Answer the user's question using ONLY the numbered records given to you — never invent facts, dates, ids, or names not present in them.",
    "Every factual claim must end with the matching bracketed citation marker, e.g. \"...shipment SHP-0002 is delayed[2].\"",
    "When a question spans more than one module (e.g. a schedule risk caused by a delayed shipment), explicitly connect the dots between the relevant records rather than listing them separately.",
    "If the records don't answer the question, say so plainly instead of guessing.",
    "Be concise and direct — 2-5 sentences unless the question needs a list.",
  ].join(" ");

  const user = `Records:\n${context}\n\nQuestion: ${query}`;
  return generateText(system, user, 0.2);
}

export interface GroundingSource {
  index: number; // 1-based, matches [n] citation markers
  title: string;
  docType: string;
  page: string;
  snippet: string;
}

/**
 * Generates a grounded answer over pre-retrieved knowledge-base passages.
 * The model is instructed to only use the provided sources and to cite
 * every claim with the matching [n] marker — the same convention the chat
 * UI already renders as clickable citation chips.
 */
export async function generateGroundedAnswer(
  query: string,
  sources: GroundingSource[]
): Promise<string> {
  if (sources.length === 0) {
    return "I couldn't find anything in the indexed knowledge base that speaks directly to that. Try rephrasing, or upload the relevant document through Module 1 — Ingestion so it's searchable here.";
  }

  const context = sources
    .map(
      (s) =>
        `[${s.index}] ${s.title} (${s.docType} — ${s.page})\n${s.snippet}`
    )
    .join("\n\n");

  const system = [
    "You are a construction/procurement project-knowledge assistant embedded in an RFI intelligence tool.",
    "Answer the user's question using ONLY the numbered source passages given to you — never use outside knowledge.",
    "Every factual claim must end with the matching bracketed citation marker, e.g. \"...minimum 2/0 AWG copper[1].\"",
    "Use a marker for every source you actually rely on; do not cite a source you didn't use.",
    "If the sources don't answer the question, say so plainly instead of guessing.",
    "Be concise and direct — 2-4 sentences unless the question needs a list.",
  ].join(" ");

  const user = `Sources:\n${context}\n\nQuestion: ${query}`;
  return generateText(system, user, 0.2);
}

export interface RfiDraftInput {
  mode: "response" | "new";
  recordTitle?: string;
  recordDiscipline?: string;
  precedent?: { id: string; title: string; project: string; resolution: string; similarity: number } | null;
  sourceTitle?: string;
  sourceDocType?: string;
  sourcePage?: string;
  sourceSnippet?: string;
  context?: string;
}

/**
 * Drafts either (a) a response to an existing RFI grounded in the closest
 * precedent, or (b) a brand-new RFI grounded in a cited source passage.
 */
export async function generateRfiDraft(input: RfiDraftInput): Promise<string> {
  const system = [
    "You draft formal Requests for Information (RFIs) and RFI responses for a commercial construction project.",
    "Write in plain, professional construction-administration language — no filler, no hedging beyond what the evidence supports.",
    "Ground every recommendation in the specific evidence given to you; don't invent facts, dates, or names not provided.",
  ].join(" ");

  if (input.mode === "response") {
    const user = input.precedent
      ? [
          `Draft a response to RFI: ${input.recordTitle} (discipline: ${input.recordDiscipline}).`,
          `Closest precedent: ${input.precedent.id} — ${input.precedent.title} (${input.precedent.project}, ${input.precedent.similarity}% similar).`,
          `Prior resolution: ${input.precedent.resolution}`,
          "Write a short recommended response consistent with that precedent, and note what the design team should confirm before it's issued.",
        ].join("\n")
      : [
          `Draft a response to RFI: ${input.recordTitle} (discipline: ${input.recordDiscipline}).`,
          "No close precedent was found in the project record.",
          "Recommend routing to the discipline engineer of record for a first-principles response, and note what information they'd need.",
        ].join("\n");
    return generateText(system, user, 0.4);
  }

  const user = [
    `Draft a new RFI referencing this source document: ${input.sourceTitle} (${input.sourceDocType}, ${input.sourcePage}).`,
    `Relevant passage: "${input.sourceSnippet}"`,
    input.context ? `Conversation context that prompted this: ${input.context}` : "",
    "Write: a one-line subject, the discipline it likely belongs to, a quote of the relevant passage, and a clear request for clarification or confirmation.",
  ]
    .filter(Boolean)
    .join("\n");
  return generateText(system, user, 0.4);
}

export interface StructuredConstraint {
  subject: string;
  operator: ">=" | "<=" | "=" | "required" | "prohibited" | "other";
  value: string;
  unit?: string;
  condition?: string;
}

export type StructuredItemType =
  | "quantitative"
  | "qualitative"
  | "standard"
  | "deliverable"
  | "process"
  | "documentation"
  | "testing"
  | "other";

export interface StructuredItem {
  /** Echoes the chunkId of whichever input chunk this came from, so the caller reattaches the REAL doc/page/section metadata rather than trusting anything location-related from the model. */
  chunkId: string;
  title: string;
  text: string;
  sourceText: string;
  category: string;
  discipline: string;
  itemType: StructuredItemType;
  constraints: StructuredConstraint[];
}

export interface StructuredChunkInput {
  chunkId: string;
  text: string;
}

const STRUCTURED_ITEM_TYPES = new Set<string>([
  "quantitative",
  "qualitative",
  "standard",
  "deliverable",
  "process",
  "documentation",
  "testing",
  "other",
]);
const CONSTRAINT_OPERATORS = new Set<string>([">=", "<=", "=", "required", "prohibited", "other"]);

interface RawStructuredItem {
  chunkId?: string;
  title?: string;
  text?: string;
  sourceText?: string;
  category?: string;
  discipline?: string;
  itemType?: string;
  constraints?: { subject?: string; operator?: string; value?: string; unit?: string; condition?: string }[];
}

interface StructuredExtractResponse {
  items?: RawStructuredItem[];
}

/**
 * Domain-agnostic requirement/evidence extraction. The SAME function and
 * prompt processes Document A (requirements/contracts/specs) and Document B
 * (proposals/submittals/POs) — only `mode` changes the framing, never the
 * schema. Nothing about voltage, battery life, IP ratings, etc. is
 * hardcoded here; `subject`, `category`, `discipline`, and `itemType` are
 * all identified dynamically per chunk, so this generalizes past electrical
 * specs to mechanical, civil, procurement, safety, IT, or any other domain.
 *
 * Self-validated at the source: `sourceText` must be an exact quote found
 * verbatim in the chunk it claims to come from (whitespace-normalized) — an
 * item whose citation doesn't check out is dropped rather than trusted,
 * which is what stops a fluent but hallucinated citation from ever reaching
 * the compliance matrix.
 */
export async function extractStructuredItems(
  chunks: StructuredChunkInput[],
  mode: "requirement" | "evidence"
): Promise<StructuredItem[]> {
  if (chunks.length === 0) return [];

  const roleLine =
    mode === "requirement"
      ? "This text comes from a requirement/contract/specification document (Document A). Extract the obligations the OTHER party (the bidder/vendor/contractor) must satisfy."
      : "This text comes from a vendor/proposal/submittal/purchase-order document (Document B). Extract factual statements describing what is offered/provided, framed so they can later be checked against a requirement.";

  const system = [
    "You are a document requirement/evidence extraction engine used across engineering, procurement, and construction domains.",
    "Analyze the supplied text without assuming any specific industry, discipline, equipment type, or document structure.",
    roleLine,
    "RULES:",
    "1. Extract only complete requirements, obligations, constraints, specifications, deliverables, prohibitions, acceptance criteria, standards, or performance statements.",
    "2. Do not treat isolated headings, bare numbers, percentages, table column labels, or sentence fragments as standalone items.",
    "3. Use the surrounding context in the chunk to reconstruct the complete statement if it's split across a heading and a value.",
    "4. Split compound statements into separate atomic items only when they cover genuinely different subjects that can be independently evaluated (e.g. a sentence naming two different measured parameters becomes two items). Do NOT split a single range or multi-part condition on the same subject (e.g. \"-10°C to 50°C\" is ONE item with two constraints on the same subject, not two items).",
    "5. Generate a short, meaningful title for each item — never just a copy of the raw sentence or a bare number.",
    "6. sourceText must be an exact, verbatim quote copied from the given chunk — do not paraphrase, summarize, or invent it. It will be rejected and discarded if it is not found verbatim in the chunk.",
    "7. Dynamically identify measurable constraints on each item: subject (what is being measured or required — plain language, e.g. \"battery design life\", \"delivery lead time\", \"insulation resistance\"; never limited to a fixed list), operator (exactly one of >=, <=, =, required, prohibited, other), value (a clean number or short value string), unit (only if applicable), and condition (only if applicable, e.g. \"at full load\"). An item may have zero, one, or several constraints.",
    "8. Do not invent items that aren't supported by the source text.",
    "9. Do not assume any predefined domain-specific fields — determine category, discipline, and itemType dynamically per item, from context.",
    "10. itemType must be exactly one of: quantitative, qualitative, standard, deliverable, process, documentation, testing, other.",
    "11. Every extracted item should be independently verifiable against the source text given.",
    'Return ONLY a JSON object of the form {"items": [{"chunkId": string, "title": string, "text": string, "sourceText": string, "category": string, "discipline": string, "itemType": string, "constraints": [{"subject": string, "operator": string, "value": string, "unit": string, "condition": string}]}, ...]} — echo the chunkId of whichever input chunk each item came from. No other text, no markdown fences.',
  ].join(" ");

  const user = chunks.map((c) => `Chunk ${c.chunkId}:\n"""${c.text}"""`).join("\n\n");

  const data = (await callGemini(`models/${CHAT_MODEL}:generateContent`, {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
  })) as GenerateContentResponse;

  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  let parsed: StructuredExtractResponse;
  try {
    parsed = JSON.parse(raw) as StructuredExtractResponse;
  } catch {
    parsed = { items: [] };
  }

  const chunkTextById = new Map(chunks.map((c) => [c.chunkId, c.text]));
  const normalize = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

  const out: StructuredItem[] = [];
  for (const it of parsed.items ?? []) {
    if (!it.chunkId || !it.title || !it.text || !it.sourceText) continue;
    const chunkText = chunkTextById.get(it.chunkId);
    // Model echoed back a chunkId we never sent it — don't guess which real
    // chunk it meant, drop the item.
    if (!chunkText) continue;
    // Self-validation: the citation must actually exist, verbatim, in the
    // chunk it claims to come from.
    if (!normalize(chunkText).includes(normalize(it.sourceText))) continue;

    const itemType = STRUCTURED_ITEM_TYPES.has(it.itemType ?? "") ? (it.itemType as StructuredItemType) : "other";
    const constraints: StructuredConstraint[] = (it.constraints ?? [])
      .filter((c) => c.subject && c.value && CONSTRAINT_OPERATORS.has(c.operator ?? ""))
      .map((c) => ({
        subject: c.subject!.slice(0, 120),
        operator: c.operator as StructuredConstraint["operator"],
        value: c.value!.slice(0, 60),
        unit: c.unit ? c.unit.slice(0, 20) : undefined,
        condition: c.condition ? c.condition.slice(0, 120) : undefined,
      }));

    out.push({
      chunkId: it.chunkId,
      title: it.title.slice(0, 120),
      text: it.text.slice(0, 500),
      sourceText: it.sourceText.slice(0, 500),
      category: (it.category || "General").slice(0, 60),
      discipline: (it.discipline || "General").slice(0, 60),
      itemType,
      constraints,
    });
  }
  return out;
}

export interface QualitativeClassifyItem {
  /** Caller-assigned index so results can be matched back up after a batch call — the model is not trusted to preserve array order under all conditions. */
  id: number;
  requirementText: string;
  requirementType: string;
  targetSnippet: string;
  targetKind: string;
}

export interface QualitativeClassifyResult {
  id: number;
  status: "Compliant" | "Deviation" | "Needs Review";
  severity: "Critical" | "Major" | "Minor" | "Info";
  note: string;
  confidence: number;
}

interface QualitativeClassifyResponse {
  results?: QualitativeClassifyResult[];
}

/**
 * Batched qualitative compliance classification — for requirement types
 * that aren't a bare numeric comparison (MATERIAL, STANDARD, MANUFACTURER,
 * REDUNDANCY, RATING, DOCUMENTATION, TEST_REQUIREMENT, BOOLEAN). A matched
 * passage already exists (from matchRequirement's retrieval step); this
 * decides whether that passage actually satisfies the requirement.
 * Always returns one result per input item, in the same order as `items`
 * (missing/malformed model output is filled with a Needs Review fallback
 * rather than dropped, so a batch never silently loses a requirement).
 */
export async function classifyQualitativeRequirements(
  items: QualitativeClassifyItem[]
): Promise<QualitativeClassifyResult[]> {
  if (items.length === 0) return [];

  const system = [
    "You are a construction/procurement compliance engine performing qualitative requirement checks.",
    "For each numbered item, decide whether the 'Matched passage' actually satisfies the 'Requirement' — using ONLY the text given, never outside knowledge about codes, standards, or manufacturers.",
    "status must be exactly one of: Compliant, Deviation, Needs Review.",
    "Use Deviation only when the matched passage clearly contradicts or fails the requirement. Use Needs Review when the passage is ambiguous, incomplete, or doesn't give enough information to decide either way — never guess.",
    "severity must be exactly one of: Critical, Major, Minor, Info. Use Critical for safety/regulatory/structural/life-safety failures, Major for functional or performance failures, Minor for minor/documentation gaps, Info when status is Compliant or Needs Review.",
    "note is one short sentence (max ~25 words) stating the specific reason for the status, grounded in the exact wording of the two texts.",
    "confidence is 0-100: how confident you are in the status you assigned.",
    "Return ONLY a JSON object of the form {\"results\": [{\"id\": number, \"status\": string, \"severity\": string, \"note\": string, \"confidence\": number}, ...]} — one entry per item, same ids as given, no other text.",
  ].join(" ");

  const user = items
    .map(
      (it) =>
        `Item ${it.id} [${it.requirementType}]\nRequirement: "${it.requirementText}"\nMatched passage (${it.targetKind}): "${it.targetSnippet}"`
    )
    .join("\n\n");

  const data = (await callGemini(`models/${CHAT_MODEL}:generateContent`, {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
  })) as GenerateContentResponse;

  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  let parsed: QualitativeClassifyResponse;
  try {
    parsed = JSON.parse(raw) as QualitativeClassifyResponse;
  } catch {
    parsed = { results: [] };
  }

  const byId = new Map((parsed.results ?? []).map((r) => [r.id, r]));
  return items.map((it) => {
    const r = byId.get(it.id);
    if (
      r &&
      ["Compliant", "Deviation", "Needs Review"].includes(r.status) &&
      ["Critical", "Major", "Minor", "Info"].includes(r.severity)
    ) {
      return {
        id: it.id,
        status: r.status,
        severity: r.severity,
        note: r.note?.slice(0, 300) || "AI classification returned no note.",
        confidence: typeof r.confidence === "number" ? Math.max(0, Math.min(100, Math.round(r.confidence))) : 60,
      };
    }
    return {
      id: it.id,
      status: "Needs Review",
      severity: "Info",
      note: "AI classification did not return a usable result for this item — needs manual review.",
      confidence: 30,
    };
  });
}

export interface ComplianceReportInput {
  requirementText: string;
  discipline: string;
  status: "Compliant" | "Deviation" | "Needs Review" | "Not Demonstrated";
  severity: "Critical" | "Major" | "Minor" | "Info";
  specTitle: string;
  specPage: string;
  specSnippet: string;
  targetTitle: string;
  targetKind: string;
  targetPage: string;
  targetSnippet: string;
  note: string;
}

/**
 * Generates a formal non-conformance / compliance report grounded strictly
 * in the requirement passage and the matched target passage — used when a
 * reviewer flags a Module 2 compliance check as a deviation.
 */
export async function generateComplianceReport(input: ComplianceReportInput): Promise<string> {
  const system = [
    "You write formal compliance / non-conformance reports (NCRs) for a commercial construction quality program.",
    "Use plain, precise construction-QA language. State the requirement, what was found, the specific gap, and a recommended disposition.",
    "Ground everything strictly in the evidence provided — never invent facts, standards, dates, or names not given to you.",
    "Keep it to one tight paragraph of 4-6 sentences plus a one-line recommended disposition.",
  ].join(" ");

  const user = [
    `Discipline: ${input.discipline}`,
    `Finding status: ${input.status} (severity: ${input.severity})`,
    `Requirement (source: ${input.specTitle}, ${input.specPage}): "${input.requirementText}"`,
    `Checked against (${input.targetKind}: ${input.targetTitle}, ${input.targetPage}): "${input.targetSnippet}"`,
    `Automated comparison note: ${input.note}`,
    "Write the compliance report now.",
  ].join("\n");

  return generateText(system, user, 0.3);
}

export interface AlternativeSupplierCandidateInput {
  name: string;
  region: string;
  matchScore: number;
  matchReasons: string[];
  onTimeRate: number;
  leadTimeWeeks: number;
  capacity: string;
  approvedVendor: boolean;
}

export interface AlternativeSupplierInput {
  itemName: string;
  category: string;
  supplierName: string;
  singleSource: boolean;
  riskLevel: "Low" | "Medium" | "High" | "Critical";
  riskScore: number;
  riskFactors: string[];
  originLocation: string;
  destinationLocation: string;
  estimatedArrival: string;
  requiredOnSiteDate?: string;
  /** Real, ranked candidates from the supplier registry (Module 4 fix #27) — NOT invented by the model. */
  candidates: AlternativeSupplierCandidateInput[];
}

/**
 * Explains the top ranked alternate suppliers (already filtered and scored
 * by lib/supply-chain-engine.ts's rankAlternativeSuppliers) for an at-risk
 * shipment. The model's job here is narrowly to explain WHY these specific,
 * real registry entries are good alternates and what to do next — it never
 * invents a vendor name; if no candidates exist it says so.
 */
export async function generateAlternativeSupplierPlan(input: AlternativeSupplierInput): Promise<string> {
  const system = [
    "You write procurement alternative-sourcing recommendations for a commercial construction project's supply chain team.",
    "You are given a short list of REAL candidate suppliers already pulled and ranked from the project's supplier registry — you must only discuss those candidates, in the order given, and must never invent a vendor name that isn't in the list.",
    "If the candidate list is empty, say plainly that no compatible alternate is on file yet and recommend adding one to the registry — do not invent one.",
    "Use plain, precise procurement language. Reference the specific risk factors and candidate match reasons given.",
    "Keep it to one tight paragraph of 4-6 sentences explaining the top candidates, plus a one-line recommended next action.",
  ].join(" ");

  const candidateText =
    input.candidates.length > 0
      ? input.candidates
          .map(
            (c, i) =>
              `${i + 1}. ${c.name} (${c.region}) \u2014 match score ${c.matchScore}/100, on-time ${c.onTimeRate}%, lead time ${c.leadTimeWeeks}wk, capacity ${c.capacity}, ${c.approvedVendor ? "approved vendor" : "not yet approved"}. Reasons: ${c.matchReasons.join("; ")}`
          )
          .join("\n")
      : "(none on file — no supplier in the registry matches this category)";

  const user = [
    `Item: ${input.itemName} (${input.category}), currently sourced from ${input.supplierName}${input.singleSource ? " (single source — no qualified alternate on file)" : ""}.`,
    `Risk level: ${input.riskLevel} (score ${input.riskScore}/100)`,
    `Route: ${input.originLocation} \u2192 ${input.destinationLocation}, estimated arrival ${input.estimatedArrival}${input.requiredOnSiteDate ? `, required on site ${input.requiredOnSiteDate}` : ""}`,
    `Risk factors:\n${input.riskFactors.map((f) => `- ${f}`).join("\n")}`,
    `Candidate alternate suppliers (real registry entries, ranked):\n${candidateText}`,
    "Write the alternative-sourcing recommendation now.",
  ].join("\n");

  return generateText(system, user, 0.35);
}

export interface MitigationPlanInput {
  activityId: string;
  activityName: string;
  discipline: string;
  riskLevel: "Low" | "Medium" | "High" | "Critical";
  riskScore: number;
  riskFactors: string[];
  startDate: string;
  finishDate: string;
  totalFloat: number;
  projectFinish: string;
  delayProbability?: number;
}

/**
 * Generates a schedule-risk mitigation plan grounded strictly in the CPM
 * output and risk factors computed by lib/schedule-engine.ts — used when a
 * scheduler escalates a Module 3 at-risk activity into the risk log.
 */
export async function generateMitigationPlan(input: MitigationPlanInput): Promise<string> {
  const system = [
    "You write schedule-risk mitigation plans for a commercial construction project scheduler.",
    "Use plain, precise project-controls language. Reference the specific risk factors given; never invent facts, dates, vendors, or standards not provided.",
    "Recommend concrete next steps (re-baseline, crew/shift changes, expedite requests, fast-tracking, escalation) appropriate to the risk factors given.",
    "Keep it to one tight paragraph of 4-6 sentences plus a one-line recommended action.",
  ].join(" ");

  const user = [
    `Activity: ${input.activityId} \u2014 ${input.activityName} (${input.discipline})`,
    `Risk level: ${input.riskLevel} (score ${input.riskScore}/100${typeof input.delayProbability === "number" ? `, predicted delay probability ${input.delayProbability}%` : ""})`,
    `Scheduled window: ${input.startDate} to ${input.finishDate} (total float: ${input.totalFloat} days)`,
    `Current project finish forecast: ${input.projectFinish}`,
    `Risk factors:\n${input.riskFactors.map((f) => `- ${f}`).join("\n")}`,
    "Write the mitigation plan now.",
  ].join("\n");

  return generateText(system, user, 0.35);
}
