import { KbDocument } from "@/lib/ingestion-data";
import { tokenize } from "@/lib/rfi-engine";
import { cosineSimilarity } from "@/lib/vector-search";
import { embedTexts } from "@/lib/ingestion/embed-client";
import {
  CompliancePassage,
  ComplianceCheck,
  ComplianceStatus,
  ParsedValue,
  RequirementType,
  Severity,
  TargetKind,
  RunChangeSummary,
  RunChangeDetail,
  severityWeight,
} from "@/lib/compliance-data";

// Requirement types that are rarely a bare numeric comparison — these go
// through qualitative (AI-assisted) classification against the matched
// passage instead of parseValue()-based numeric comparison. NUMERIC and
// RATING (which is frequently a plain number + unit, e.g. "IP54"/"NEMA 3R"
// aside) still attempt the deterministic numeric path first and only fall
// here if no comparable value could be parsed on both sides.
const QUALITATIVE_TYPES = new Set<RequirementType>([
  "BOOLEAN",
  "MATERIAL",
  "STANDARD",
  "MANUFACTURER",
  "REDUNDANCY",
  "DOCUMENTATION",
  "TEST_REQUIREMENT",
]);

// ---------------------------------------------------------------------------
// Document role classification — which KB documents are "specs" (the source
// of requirements) vs "targets" (what gets checked against them). Driven by
// Module 1's own classification field, not a separate manual step.
// ---------------------------------------------------------------------------

const SPEC_CLASSIFICATIONS = new Set(["Specification"]);

const TARGET_KIND_BY_CLASSIFICATION: Record<string, TargetKind> = {
  "Purchase Order": "Purchase Order",
  "Shop Drawing": "Shop Drawing",
  Submittal: "Vendor Submittal",
  "Vendor Submittal": "Vendor Submittal",
};

function targetKindFor(doc: KbDocument): TargetKind | null {
  return TARGET_KIND_BY_CLASSIFICATION[doc.classification] ?? null;
}

// ---------------------------------------------------------------------------
// Requirement sentence extraction — a sentence counts as a "requirement" if
// it uses normative/prescriptive language or states a concrete measured
// value. Both signals are common in construction specs.
// ---------------------------------------------------------------------------

const NORMATIVE_PATTERN =
  /\b(shall|must|minimum|maximum|not less than|not exceed|not to exceed|required|rated|per\s|no exceptions?)\b/i;

// Unit alternatives that are prefixes of other units (kv is a prefix of
// kva) must be listed AFTER the longer unit, or the regex engine will
// greedily accept the short match and strand the rest ("500 kVA" would
// otherwise parse as "500 kV" with a dangling "A").
const VALUE_PATTERN =
  /(\d+\/0|\d+(?:,\d{3})*(?:\.\d+)?)[\s-]*(awg|ga\.?|gauge|lb\/tile|psf|psi|kva|mva|kw\b|amp[s]?|a\b|kv|v\b|volts?|ft|feet|in\.?|inch(?:es)?|mm|cm|m\b|kg|lb[s]?|%\s?rh|%|rh\b|db\b|hz\b|years?|yrs?|weeks?|days?|hours?|min(?:ute)?s?|sec(?:ond)?s?|degrees?|°f|°c|\$)\b/i;

// Leading clause/requirement numbering, e.g. "3.2.1 Conductors shall be
// sized..." or "Clause 4.5.2: The system shall...". Optional — most
// requirement sentences won't have one, and that's fine; it's recorded
// when present so a result can point back to a specific numbered clause
// instead of just "found somewhere in this document".
const CLAUSE_PATTERN = /^(?:clause\s+|section\s+|para(?:graph)?\s+|item\s+)?(\d{1,3}(?:\.\d{1,4}){1,4})\b[.:)\u2013-]?\s+/i;

function extractClauseId(sentence: string): string | undefined {
  const m = sentence.match(CLAUSE_PATTERN);
  return m ? m[1] : undefined;
}

// Boilerplate that leaks in at the front of a clause when a spec table gets
// flattened to plain text during extraction — e.g. a "Parameter | Requirement
// / Offer" table header ends up prepended to the first cell's content. Only
// stripped from the very start of a clause, never mid-sentence, so it can't
// eat real content.
const TABLE_HEADER_NOISE =
  /^[A-Z][A-Za-z,()/&\s]{0,80}?\bParameter\b\s+(?:Requirement\s*\/\s*Offer|Requirement|Offer)\s*[:\-]?\s*|^\s*(?:parameter\s+)?(?:requirement\s*\/\s*offer|requirement|offer)\s*[:\-]?\s*/i;

// Common construction/procurement parameter vocabulary — matched against an
// atomic clause to produce a short, human-readable label ("Design life",
// "Battery type") instead of surfacing the raw clause text as its own
// heading. Deliberately a flat, easy-to-extend list rather than an attempt
// at general-purpose NLP labeling — it only needs to cover the vocabulary
// that actually shows up in specs and datasheets.
// Each entry also carries a stable machine `key` — this is what lets a spec
// clause and a vendor clause be matched to each other as "the same
// parameter" instead of relying on chunk-level semantic similarity, which is
// what let e.g. an IEC standard requirement get compared against a nearby
// "40°C ambient" value that merely lived in the same passage. Order matters
// (first match wins): more specific patterns (e.g. "output voltage") must
// precede more generic ones (e.g. "voltage rating") that would otherwise
// swallow them.
const PARAMETER_DEFS: { pattern: RegExp; label: string; key: string }[] = [
  [/design\s*life/i, "Design life", "design-life"],
  [/(operating|ambient|storage)\s*temperature/i, "Operating temperature", "operating-temperature"],
  [/humidity|\bRH\b/i, "Humidity", "humidity"],
  [/altitude/i, "Altitude", "altitude"],
  [/overload/i, "Overload capacity", "overload-capacity"],
  [/\bcapacity\b/i, "Capacity", "capacity"],
  [/output\s*voltage/i, "Output voltage", "output-voltage"],
  [/input\s*voltage/i, "Input voltage", "input-voltage"],
  [/voltage\s*rating|rated\s*voltage/i, "Voltage rating", "voltage-rating"],
  [/output\s*frequency/i, "Output frequency", "output-frequency"],
  [/input\s*frequency|\bfrequency\b/i, "Input frequency", "input-frequency"],
  [/current\s*rating|rated\s*current/i, "Current rating", "current-rating"],
  [/short[- ]circuit/i, "Short-circuit rating", "short-circuit-rating"],
  [/(battery\s*)?autonomy|backup\s*time/i, "Battery autonomy", "battery-autonomy"],
  [/\befficiency\b/i, "Efficiency", "efficiency"],
  [/\bweight\b/i, "Weight", "weight"],
  [/dimensions?|\bsize\b/i, "Dimensions", "dimensions"],
  [/warrant(y|ies)/i, "Warranty period", "warranty-period"],
  [/(maintenance[- ]free|VRLA|battery\s*type)/i, "Battery type", "battery-type"],
  [/parallel(ing)?\s*(capability|operation|redundan\w*)?/i, "Parallel capability", "parallel-capability"],
  [/redundan(t|cy)|N\+1/i, "Redundancy", "redundancy"],
  [/(cable|conductor|wire)\s*(size|gauge)/i, "Conductor size", "conductor-size"],
  [/fire[- ]?rat(ed|ing)/i, "Fire rating", "fire-rating"],
  [/noise\s*level|sound\s*level|\bdB\b/i, "Noise level", "noise-level"],
  [/insulation/i, "Insulation type", "insulation-type"],
  [/enclosure|\bIP\s?\d{2}\b|NEMA\s?\d/i, "Enclosure rating", "enclosure-rating"],
  [/response\s*time/i, "Response time", "response-time"],
  [/pressure/i, "Pressure rating", "pressure-rating"],
  [/flow\s*rate/i, "Flow rate", "flow-rate"],
  [/duty\s*cycle/i, "Duty cycle", "duty-cycle"],
  [/communication|modbus|snmp|bacnet|\bprotocol\b/i, "Communication interface", "communication-interface"],
  [/\bBMS\b|battery\s*management/i, "BMS", "bms"],
  [/\bEPO\b|emergency\s*power\s*off/i, "EPO", "epo"],
].map(([pattern, label, key]) => ({ pattern: pattern as RegExp, label: label as string, key: key as string }));

function deriveParameterLabel(clause: string): string {
  for (const def of PARAMETER_DEFS) {
    if (def.pattern.test(clause)) return def.label;
  }
  // No known parameter matched — fall back to a short label built from the
  // clause itself rather than a fixed "Other" bucket, so results still read
  // as parameter names rather than raw sentence fragments.
  const stripped = clause
    .replace(NORMATIVE_PATTERN, "")
    .replace(/^[\s,:;-]+/, "")
    .trim();
  const words = (stripped || clause).split(/\s+/).slice(0, 6).join(" ");
  return words.length > 48 ? `${words.slice(0, 45)}...` : words;
}

/** Stable machine key for the parameter a clause is about, or null when it doesn't match any known parameter vocabulary — used to match a spec clause to the *same* vendor clause instead of the nearest-sounding passage. */
function parameterKeyFor(clause: string): string | null {
  for (const def of PARAMETER_DEFS) {
    if (def.pattern.test(clause)) return def.key;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Standards references — "IEC 62040-1/-2/-3" style callouts get parsed into
// a family + set of declared parts so a requirement like "IEC 62040-1/-2/-3"
// can be deterministically compared against vendor text like "IEC 62040-1/-3,
// 62040-2 not declared" instead of being handed to the LLM as raw prose.
// Heuristic, not a general standards-citation parser — scoped to the
// "FAMILY NNNNN[-P[/−P...]]" pattern that's near-universal in construction
// and electrical specs (IEC/UL/NFPA/ANSI/IEEE/NEMA/ISO/NEC).
// ---------------------------------------------------------------------------

const STANDARD_FAMILY = /\b(IEC|UL|NFPA|ANSI|IEEE|NEMA|ISO|NEC)\b/i;
const STANDARD_BASE_TOKEN = /(\d{2,6})((?:\s*[\/-]+\s*\d+)*)/g;
// No digit allowed in the gap between a part number and "not declared" —
// otherwise a later negated part (".. 62040-2 not declared") would
// incorrectly also swallow earlier, unrelated parts in the same sentence
// ("62040-1/-3, 62040-2 not declared" would wrongly mark 1 and 3 excluded
// too, since they're within the same 40-character window as "2").
const NOT_DECLARED_NEAR = /^[^.;\d]{0,25}\bnot\s+(declared|certified|provided|included|met|compliant|available|addressed)\b/i;

export interface StandardRef {
  /** e.g. "IEC 62040" */
  family: string;
  /** Declared/required sub-parts, e.g. {"1","2","3"}. "*" means the base standard was named with no specific part. */
  parts: Set<string>;
  /** Parts explicitly negated in the source text (e.g. "62040-2 not declared"). */
  excludedParts: Set<string>;
}

export function parseStandardRefs(text: string): StandardRef[] {
  const familyMatch = text.match(STANDARD_FAMILY);
  if (!familyMatch) return [];
  const familyPrefix = familyMatch[1].toUpperCase();
  const refs = new Map<string, StandardRef>();

  STANDARD_BASE_TOKEN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = STANDARD_BASE_TOKEN.exec(text))) {
    const base = m[1];
    if (base.length < 3) continue; // skip stray small numbers unrelated to a standard code
    const family = `${familyPrefix} ${base}`;
    if (!refs.has(family)) refs.set(family, { family, parts: new Set(), excludedParts: new Set() });
    const ref = refs.get(family)!;

    const suffix = m[2] || ""; // e.g. "-1/-3" — the whole continuation chain, captured in one match
    const suffixStart = m.index + m[0].length - suffix.length;
    const partMatches = [...suffix.matchAll(/\d+/g)];

    if (partMatches.length === 0) {
      const after = text.slice(m.index + m[0].length);
      if (NOT_DECLARED_NEAR.test(after)) ref.excludedParts.add("*");
      else ref.parts.add("*");
      continue;
    }
    for (const pm of partMatches) {
      const part = pm[0];
      const partEnd = suffixStart + pm.index! + part.length;
      const after = text.slice(partEnd);
      if (NOT_DECLARED_NEAR.test(after)) ref.excludedParts.add(part);
      else ref.parts.add(part);
    }
  }
  return Array.from(refs.values());
}

function formatParts(ref: StandardRef): string {
  const parts = Array.from(ref.parts).filter((p) => p !== "*").sort();
  if (parts.length === 0) return ref.family;
  return `${ref.family}-${parts.join("/-")}`;
}

/**
 * Deterministic comparison for STANDARD-type requirements where both the
 * spec clause and the matched vendor clause contain a recognizable standard
 * code. Every required part must appear in the vendor's declared parts for
 * the same family, or it's a deviation — no LLM judgment call involved.
 */
export function classifyStandardRefs(
  specRefs: StandardRef[],
  targetRefs: StandardRef[]
): { status: ComplianceStatus; severity: Severity; note: string; comparisonConfidence: number } {
  const targetByFamily = new Map(targetRefs.map((r) => [r.family, r]));
  const requiredDescs: string[] = [];
  const offeredDescs: string[] = [];
  let deviates = false;

  for (const spec of specRefs) {
    requiredDescs.push(formatParts(spec));
    const requiredParts = Array.from(spec.parts).filter((p) => p !== "*");
    const target = targetByFamily.get(spec.family);
    if (!target) {
      deviates = true;
      offeredDescs.push(`${spec.family} not addressed in vendor documentation`);
      continue;
    }
    const offeredParts = Array.from(target.parts).filter((p) => p !== "*");
    const missing = requiredParts.filter((p) => !offeredParts.includes(p));
    if (missing.length > 0 || (requiredParts.length === 0 && target.parts.size === 0 && target.excludedParts.size > 0)) {
      deviates = true;
    }
    let desc = formatParts(target);
    if (target.excludedParts.size > 0) {
      desc += `, ${Array.from(target.excludedParts)
        .sort()
        .map((p) => `${target.family}-${p} not declared`)
        .join(", ")}`;
      deviates = true;
    }
    offeredDescs.push(desc);
  }

  const requiredStr = requiredDescs.join("; ");
  const offeredStr = offeredDescs.join("; ") || "not addressed in vendor documentation";
  const note = `Required: ${requiredStr}. Offered: ${offeredStr}.`;

  return deviates
    ? { status: "Deviation", severity: "Major", note, comparisonConfidence: 90 }
    : { status: "Compliant", severity: "Info", note, comparisonConfidence: 90 };
}

/**
 * Splits a requirement sentence into one clause per parameter, instead of
 * treating the whole sentence as a single atomic requirement. This matters
 * most for table-derived text, where extraction often flattens an entire
 * spec row — several distinct parameters — into one run-on string (e.g.
 * "Battery VRLA maintenance-free; minimum 10-year design life; capacity
 * 100Ah"). Semicolons are the primary, safest split point; within any
 * semicolon-delimited part that still bundles more than one measured value,
 * a secondary comma/"and" split is attempted, but only kept if it actually
 * separates distinct values — otherwise the part is left intact. A sentence
 * with a single parameter and no bundling just comes back as one clause, so
 * ordinary prose requirements are unaffected.
 */
export function splitIntoAtomicClauses(sentence: string): string[] {
  const cleaned = sentence.replace(TABLE_HEADER_NOISE, "").trim();
  const base = cleaned.length > 0 ? cleaned : sentence;

  const bySemicolon = base
    .split(/;\s*/)
    .map((p) => p.replace(TABLE_HEADER_NOISE, "").trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const part of bySemicolon) {
    // Split on a comma (unless it's immediately followed by a 3-digit
    // thousands-grouping continuation, so "100, 000" stays intact) or a
    // standalone " and " between two lowercase words — both common list
    // separators between bundled parameters. Deliberately allows the text
    // right after the comma to start with a digit ("...maintenance-free,
    // 8-year design life") — a prior version required a letter there, which
    // meant any bundled part that happened to start with a number never
    // split off at all.
    const bySeparator = part
      .split(/,\s+(?!\d{3}\b)|\s+and\s+(?=[a-z])/i)
      .map((p) => p.trim())
      .filter(Boolean);
    if (bySeparator.length <= 1) {
      out.push(part);
      continue;
    }
    // Accept the split when most of the resulting pieces individually look
    // like a distinct parameter — either a measured value ("415 V") or a
    // recognizable attribute keyword ("IP20", "Modbus", "EPO", "parallel
    // capable"). This catches both multi-value runs ("50 Hz ±5%, 415 V")
    // and attribute lists that carry few or no numbers ("RH, IP20, noise,
    // communication, BMS, EPO, parallel capability") — the old rule
    // required 2+ pieces to each carry their own number, which missed the
    // latter case entirely.
    const signalBearing = bySeparator.filter(
      (p) => VALUE_PATTERN.test(p) || STANDARD_FAMILY.test(p) || parameterKeyFor(p) !== null
    ).length;
    if (signalBearing >= Math.min(2, bySeparator.length)) {
      out.push(...bySeparator);
    } else {
      out.push(part);
    }
  }
  return out.length > 0 ? out : [sentence];
}

/**
 * Rejects leftover fragments that survive sentence/clause splitting but
 * aren't themselves a requirement — e.g. "manuals." left behind when
 * "submit test reports and O&M manuals" gets split on "and" but only the
 * first half kept the normative anchor ("shall submit"). A fragment is kept
 * if it's long enough to plausibly stand alone, or — even if short — it
 * carries its own recognizable signal (a value, a standard code, or a known
 * parameter keyword like "IP20").
 */
function isValidClauseFragment(clause: string): boolean {
  const trimmed = clause.trim();
  if (trimmed.length < 6) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 3) return true;
  return VALUE_PATTERN.test(trimmed) || STANDARD_FAMILY.test(trimmed) || parameterKeyFor(trimmed) !== null;
}

// A "compliance summary" block is a table that's already an aggregation of
// several other requirements (Parameter / Requirement / Offered / Status
// columns flattened to text) rather than a single normative clause. Treating
// it as one atomic requirement is how a block covering many parameters ends
// up being marked COMPLIANT/DEVIATION as a unit. Detected structurally
// rather than by a fixed heading string: either it repeats result-status
// words (a real spec clause says this once, a summary table says it once
// per row), or it densely names several distinct known parameters together
// with several separate measured values in one span of text.
function looksLikeSummaryTable(text: string): boolean {
  const statusHits = (text.match(/\b(compliant|deviation|needs review|not demonstrated)\b/gi) ?? []).length;
  if (statusHits >= 2) return true;
  const paramHits = PARAMETER_DEFS.reduce((n, d) => n + (d.pattern.test(text) ? 1 : 0), 0);
  const valueHits = (text.match(new RegExp(VALUE_PATTERN.source, "gi")) ?? []).length;
  return paramHits >= 4 && valueHits >= 4;
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
}

export interface ExtractedRequirement {
  docId: string;
  docTitle: string;
  docType: string;
  page: string;
  text: string;
  fullText: string;
  /** Leading clause/section number parsed from the sentence itself, e.g. "3.2.1" — undefined when the sentence doesn't start with one. */
  clauseId?: string;
  /** Short parameter name derived from this clause, e.g. "Design life". */
  parameterLabel: string;
  /** Stable machine key for parameterLabel, e.g. "design-life" — null when the clause doesn't match a known parameter. Used for exact spec↔vendor matching instead of passage similarity. */
  parameterKey: string | null;
  /** Standard codes (IEC/UL/NFPA/...) referenced in this clause, if any. */
  standardRefs: StandardRef[];
  /** Present when this requirement came from the AI structured-extraction pipeline rather than the regex fallback. Dynamic, domain-agnostic constraints (subject/operator/value/unit/condition) as extracted by the model — no fixed parameter vocabulary. */
  aiConstraints?: StructuredConstraint[];
  aiCategory?: string;
  aiDiscipline?: string;
  aiItemType?: StructuredItemType;
}

export function extractRequirements(doc: KbDocument): ExtractedRequirement[] {
  const out: ExtractedRequirement[] = [];
  const seen = new Set<string>();

  function consider(text: string, page: string) {
    for (const sentence of splitSentences(text)) {
      // Bundled compliance-summary tables (Parameter/Requirement/Offered/
      // Status flattened to text) aggregate several other requirements —
      // treating the block as one atomic requirement is how a whole
      // efficiency/summary table ends up COMPLIANT as a unit. Skip it
      // entirely rather than atomize it.
      if (looksLikeSummaryTable(sentence)) continue;
      // Gate at the sentence level, same as before — but once a sentence
      // qualifies, every atomic clause split out of it is kept even if an
      // individual clause (e.g. "VRLA maintenance-free") doesn't itself
      // contain a normative word or measured value. The normative anchor
      // for the whole requirement ("shall have...") often sits before a
      // list of qualities that get split apart from it.
      if (!NORMATIVE_PATTERN.test(sentence) && !VALUE_PATTERN.test(sentence)) continue;
      const clauseId = extractClauseId(sentence);
      for (const clause of splitIntoAtomicClauses(sentence)) {
        if (!isValidClauseFragment(clause)) continue; // leftover noise fragment, e.g. "manuals."
        const key = clause.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          docId: doc.id,
          docTitle: doc.name,
          docType: doc.classification,
          page,
          text: clause,
          fullText: sentence,
          clauseId,
          parameterLabel: deriveParameterLabel(clause),
          parameterKey: parameterKeyFor(clause),
          standardRefs: parseStandardRefs(clause),
        });
      }
    }
  }

  if (doc.chunks.length > 0) {
    for (const chunk of doc.chunks) consider(chunk.text || chunk.preview, chunk.heading);
  } else if (doc.extractedText) {
    consider(doc.extractedText, `${doc.pages} pg${doc.pages === 1 ? "" : "s"}`);
  }

  return out;
}

// ---------------------------------------------------------------------------
// AI structured extraction (Document A / Document B, generic schema) — the
// primary extraction path. `extractRequirements` above (regex-based) is now
// the fallback used only when this is unavailable, not the primary path:
// a fixed parameter vocabulary can't generalize past the domains it was
// written for, whereas this dynamically identifies subject/category/
// discipline/constraints per item, for any document type.
// ---------------------------------------------------------------------------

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

interface StructuredItem {
  chunkId: string;
  title: string;
  text: string;
  sourceText: string;
  category: string;
  discipline: string;
  itemType: StructuredItemType;
  constraints: StructuredConstraint[];
}

interface StructuredChunkRef {
  chunkId: string;
  text: string;
  page: string;
}

function docChunksForStructuredExtraction(doc: KbDocument): StructuredChunkRef[] {
  if (doc.chunks.length > 0) {
    return doc.chunks.map((c) => ({ chunkId: `${doc.id}::${c.id}`, text: c.text || c.preview, page: c.heading }));
  }
  if (doc.extractedText) {
    return [{ chunkId: `${doc.id}::full`, text: doc.extractedText, page: `${doc.pages} pg${doc.pages === 1 ? "" : "s"}` }];
  }
  return [];
}

const STRUCTURED_BATCH_CHAR_BUDGET = 6000;

/**
 * Calls the structured-extraction API in character-budgeted batches.
 * Returns null (not []) when the AI pass is unavailable — a real empty
 * result and "the API failed" need to be distinguishable so the caller can
 * fall back to the regex pipeline only in the latter case, not silently
 * accept "this document has zero requirements" from a network error.
 */
async function extractStructuredAI(
  chunks: { chunkId: string; text: string }[],
  mode: "requirement" | "evidence"
): Promise<StructuredItem[] | null> {
  if (chunks.length === 0) return [];

  const batches: { chunkId: string; text: string }[][] = [];
  let current: { chunkId: string; text: string }[] = [];
  let currentChars = 0;
  for (const c of chunks) {
    if (current.length > 0 && currentChars + c.text.length > STRUCTURED_BATCH_CHAR_BUDGET) {
      batches.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(c);
    currentChars += c.text.length;
  }
  if (current.length > 0) batches.push(current);

  const out: StructuredItem[] = [];
  for (const batch of batches) {
    try {
      const res = await fetch("/api/compliance/extract-structured", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chunks: batch, mode }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { items?: StructuredItem[] };
      out.push(...(data.items ?? []));
    } catch {
      return null;
    }
  }
  return out;
}

/**
 * Extracts requirements from spec documents via the AI structured pipeline,
 * falling back to the regex pipeline (per document) wherever the AI pass
 * didn't produce anything for that document — including a total outage,
 * in which case every document falls back.
 */
export async function extractRequirementsHybrid(
  specDocs: KbDocument[]
): Promise<{ specDoc: KbDocument; req: ExtractedRequirement }[]> {
  const chunksByDoc = new Map(specDocs.map((d) => [d.id, docChunksForStructuredExtraction(d)]));
  const allChunks = specDocs.flatMap((d) => chunksByDoc.get(d.id)!.map((c) => ({ chunkId: c.chunkId, text: c.text })));

  const aiItems = await extractStructuredAI(allChunks, "requirement");
  if (aiItems === null) {
    return specDocs.flatMap((specDoc) => extractRequirements(specDoc).map((req) => ({ specDoc, req })));
  }

  const chunkMeta = new Map<string, { doc: KbDocument; page: string }>();
  for (const doc of specDocs) {
    for (const c of chunksByDoc.get(doc.id)!) chunkMeta.set(c.chunkId, { doc, page: c.page });
  }

  const seen = new Set<string>();
  const out: { specDoc: KbDocument; req: ExtractedRequirement }[] = [];
  for (const item of aiItems) {
    const located = chunkMeta.get(item.chunkId);
    if (!located) continue; // model echoed an unknown chunkId — never guess which real chunk it meant
    const key = `${located.doc.id}::${item.text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      specDoc: located.doc,
      req: {
        docId: located.doc.id,
        docTitle: located.doc.name,
        docType: located.doc.classification,
        page: located.page,
        text: item.text,
        fullText: item.sourceText,
        clauseId: extractClauseId(item.sourceText),
        parameterLabel: item.title,
        // Still computed as a cheap secondary signal alongside the AI's
        // dynamic subject — doesn't replace it, but costs nothing and
        // keeps the deterministic standards path working even when a
        // matched candidate came from the regex fallback instead of AI.
        parameterKey: parameterKeyFor(item.text),
        standardRefs: parseStandardRefs(item.text),
        aiConstraints: item.constraints,
        aiCategory: item.category,
        aiDiscipline: item.discipline,
        aiItemType: item.itemType,
      },
    });
  }

  // A document with zero AI-extracted requirements is far more likely to
  // mean "the model found nothing usable in this document's chunks" than
  // "this document has no requirements" — fall back to regex for that
  // document only, so no uploaded spec goes unscanned.
  const docsWithAiResults = new Set(out.map((o) => o.specDoc.id));
  for (const specDoc of specDocs) {
    if (docsWithAiResults.has(specDoc.id)) continue;
    out.push(...extractRequirements(specDoc).map((req) => ({ specDoc, req })));
  }

  return out;
}

// ---------------------------------------------------------------------------
// Requirement type classification (schema, not just free text) — order
// matters, first match wins, roughly most-specific to most-generic.
// ---------------------------------------------------------------------------

const REQUIREMENT_TYPE_PATTERNS: [RequirementType, RegExp][] = [
  ["TEST_REQUIREMENT", /\b(test(ed|ing)?|inspection|commission(ed|ing)?|verified by test|factory acceptance)\b/i],
  ["DOCUMENTATION", /\b(submit(tal)?|certif(y|icate|ied)|documentation|record drawing|as-?built|warrant(y|ies)|O&M manual)\b/i],
  ["STANDARD", /\b(ANSI|ASTM|IEEE|NEC|NFPA|UL\s?\d|IEC|ISO\s?\d|per\s+(code|standard))\b/i],
  ["MANUFACTURER", /\b(manufactur(er|ed)|approved (vendor|manufacturer|equal)|listed manufacturer)\b/i],
  ["REDUNDANCY", /\b(redundan(t|cy)|N\+1|dual[- ]feed|backup (system|unit)|failover)\b/i],
  ["RATING", /\b(rated|rating|IP\d{2}|NEMA\s?\d|fire[- ]rated|voltage rating)\b/i],
  ["MATERIAL", /\b(copper|aluminum|steel|galvaniz|stainless|concrete|conduit material|insulation type)\b/i],
  ["BOOLEAN", /\b(shall (have|include|provide|be equipped with)|must (have|include)|required to have)\b/i],
];

export function classifyRequirementType(text: string): RequirementType {
  for (const [type, pattern] of REQUIREMENT_TYPE_PATTERNS) {
    // BOOLEAN's pattern ("shall have/include/provide...") is generic
    // preamble phrasing that just as often introduces a numeric spec
    // ("shall provide RH 5-95%") as an actual yes/no feature ("shall
    // include a BMS"). Check it last, after the more specific categories
    // above and after a bare value check, so a parseable value wins.
    if (type === "BOOLEAN") continue;
    if (pattern.test(text)) return type;
  }
  if (VALUE_PATTERN.test(text)) return "NUMERIC";
  return "BOOLEAN";
}

// ---------------------------------------------------------------------------
// Value parsing — handles plain numeric+unit pairs and AWG wire gauge,
// which needs its own ordering (2/0 AWG is *larger* than 1/0 AWG, which is
// larger than plain "1 AWG").
// ---------------------------------------------------------------------------

export function parseValue(text: string): ParsedValue | null {
  const m = text.match(VALUE_PATTERN);
  if (!m) return null;
  const rawNumber = m[1].replace(/,/g, "");
  const unitRaw = m[2].toLowerCase();

  if (/awg|ga\.?|gauge/.test(unitRaw)) {
    return { raw: m[0], number: awgRank(rawNumber), unit: "AWG" };
  }

  const number = parseFloat(rawNumber);
  if (Number.isNaN(number)) return null;
  const unit = normalizeUnit(unitRaw);
  return { raw: m[0], number, unit };
}

/** Higher rank = physically larger conductor. n/0 sizes rank above plain n AWG sizes. */
function awgRank(raw: string): number {
  if (raw.includes("/0")) {
    const n = parseInt(raw.split("/")[0], 10) || 0;
    return 100 + n;
  }
  const n = parseFloat(raw);
  return 100 - n;
}

function normalizeUnit(u: string): string {
  const map: Record<string, string> = {
    "a": "amps",
    "amp": "amps",
    "amps": "amps",
    "v": "volts",
    "volt": "volts",
    "volts": "volts",
    "ft": "ft",
    "feet": "ft",
    "in": "in",
    "in.": "in",
    "inch": "in",
    "inches": "in",
    "lb": "lb",
    "lbs": "lb",
    "week": "weeks",
    "weeks": "weeks",
    "day": "days",
    "days": "days",
    "hour": "hours",
    "hours": "hours",
    "kva": "kVA",
    "mva": "MVA",
    "kw": "kW",
    "kv": "kV",
    "year": "years",
    "years": "years",
    "yr": "years",
    "yrs": "years",
    "min": "minutes",
    "mins": "minutes",
    "minute": "minutes",
    "minutes": "minutes",
    "sec": "seconds",
    "secs": "seconds",
    "second": "seconds",
    "seconds": "seconds",
    "hz": "Hz",
    "db": "dB",
    "rh": "%",
    "%rh": "%",
    "% rh": "%",
  };
  return map[u] ?? u;
}

// ---------------------------------------------------------------------------
// Matching a requirement to the best passage in candidate target documents,
// reusing the same tokenize/overlap scoring Module 6 uses for retrieval.
// ---------------------------------------------------------------------------

interface Candidate {
  doc: KbDocument;
  kind: TargetKind;
  page: string;
  /** The atomic clause text (one parameter), not the whole source chunk — this is what gets shown as "Found:" evidence and what parseValue() runs against. */
  text: string;
  tokens: string[];
  /** Present when this candidate's parent chunk was embedded during ingestion (Module 1). Atomic candidates split from the same chunk share its embedding, since embeddings aren't computed per-clause. AI-atomized candidates (finer-grained than a chunk) don't carry one — subject/keyword overlap covers matching for those instead. */
  embedding?: number[];
  /** Stable parameter key derived from this clause, e.g. "design-life" — null when it doesn't match known vocabulary. */
  parameterKey: string | null;
  parameterLabel: string;
  standardRefs: StandardRef[];
  /** Present when this candidate came from the AI evidence-extraction pipeline — dynamic constraints (subject/operator/value/unit), no fixed vocabulary. */
  aiConstraints?: StructuredConstraint[];
}

/**
 * Splits a vendor/target chunk's text into atomic per-parameter candidates,
 * mirroring extractRequirements() on the spec side. Unlike the spec side,
 * target text is descriptive prose/datasheet copy, not normative "shall"
 * language, so the sentence-level gate here is: carries a measured value,
 * names a standard code, or matches a known parameter keyword — any one is
 * enough to keep it as a candidate worth atomizing.
 */
function atomizeTargetText(text: string): { clause: string; parameterKey: string | null; parameterLabel: string; standardRefs: StandardRef[] }[] {
  const out: { clause: string; parameterKey: string | null; parameterLabel: string; standardRefs: StandardRef[] }[] = [];
  for (const sentence of splitSentences(text)) {
    if (looksLikeSummaryTable(sentence)) continue;
    if (!VALUE_PATTERN.test(sentence) && !STANDARD_FAMILY.test(sentence) && parameterKeyFor(sentence) === null) continue;
    for (const clause of splitIntoAtomicClauses(sentence)) {
      if (!isValidClauseFragment(clause)) continue;
      out.push({
        clause,
        parameterKey: parameterKeyFor(clause),
        parameterLabel: deriveParameterLabel(clause),
        standardRefs: parseStandardRefs(clause),
      });
    }
  }
  return out;
}

/** Regex-based candidate construction for a single target document — the fallback path, used whole-scale when AI evidence extraction is unavailable, or per-document when the AI pass produced nothing for that specific document. */
function regexCandidatesForDoc(doc: KbDocument, kind: TargetKind): Candidate[] {
  const out: Candidate[] = [];
  if (doc.chunks.length > 0) {
    for (const chunk of doc.chunks) {
      const chunkText = chunk.text || chunk.preview;
      const atoms = atomizeTargetText(chunkText);
      if (atoms.length === 0) {
        // Nothing atomized out of this chunk (e.g. pure narrative text
        // with no values/standards/known parameters) — fall back to the
        // whole chunk as a single candidate so it's still searchable via
        // semantic/keyword match for qualitative requirement types.
        out.push({
          doc,
          kind,
          page: chunk.heading,
          text: chunkText,
          tokens: tokenize(`${doc.name} ${chunk.heading} ${chunkText}`),
          embedding: chunk.embedding,
          parameterKey: null,
          parameterLabel: deriveParameterLabel(chunkText),
          standardRefs: [],
        });
        continue;
      }
      for (const atom of atoms) {
        out.push({
          doc,
          kind,
          page: chunk.heading,
          text: atom.clause,
          tokens: tokenize(`${doc.name} ${chunk.heading} ${atom.clause}`),
          embedding: chunk.embedding,
          parameterKey: atom.parameterKey,
          parameterLabel: atom.parameterLabel,
          standardRefs: atom.standardRefs,
        });
      }
    }
  } else if (doc.extractedText) {
    out.push({
      doc,
      kind,
      page: `${doc.pages} pg${doc.pages === 1 ? "" : "s"}`,
      text: doc.extractedText,
      tokens: tokenize(`${doc.name} ${doc.extractedText}`),
      parameterKey: null,
      parameterLabel: deriveParameterLabel(doc.extractedText),
      standardRefs: parseStandardRefs(doc.extractedText),
    });
  } else {
    const meta = Object.entries(doc.metadata).map(([k, v]) => `${k}: ${v}`).join(", ");
    out.push({
      doc,
      kind,
      page: `${doc.pages} pg${doc.pages === 1 ? "" : "s"}`,
      text: meta,
      tokens: tokenize(`${doc.name} ${meta}`),
      parameterKey: null,
      parameterLabel: deriveParameterLabel(meta),
      standardRefs: [],
    });
  }
  return out;
}

/**
 * Builds the searchable candidate pool for every target (PO/shop
 * drawing/vendor submittal) document. Tries AI evidence-extraction first —
 * same generic engine as the spec side, so a candidate carries dynamic
 * `aiConstraints` rather than only a fixed parameterKey — falling back to
 * the regex atomizer per-document (or entirely, on a total outage).
 */
async function candidatesFor(documents: KbDocument[]): Promise<Candidate[]> {
  const targetDocs = documents.filter((d) => targetKindFor(d) !== null);
  if (targetDocs.length === 0) return [];

  const chunksByDoc = new Map(targetDocs.map((d) => [d.id, docChunksForStructuredExtraction(d)]));
  const allChunks = targetDocs.flatMap((d) => chunksByDoc.get(d.id)!.map((c) => ({ chunkId: c.chunkId, text: c.text })));
  const aiItems = await extractStructuredAI(allChunks, "evidence");

  if (aiItems === null) {
    return targetDocs.flatMap((doc) => regexCandidatesForDoc(doc, targetKindFor(doc)!));
  }

  const chunkMeta = new Map<string, { doc: KbDocument; kind: TargetKind; page: string }>();
  for (const doc of targetDocs) {
    const kind = targetKindFor(doc)!;
    for (const c of chunksByDoc.get(doc.id)!) chunkMeta.set(c.chunkId, { doc, kind, page: c.page });
  }

  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const item of aiItems) {
    const located = chunkMeta.get(item.chunkId);
    if (!located) continue;
    const key = `${located.doc.id}::${item.text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      doc: located.doc,
      kind: located.kind,
      page: located.page,
      text: item.sourceText,
      tokens: tokenize(`${located.doc.name} ${located.page} ${item.text}`),
      parameterKey: parameterKeyFor(item.text),
      parameterLabel: item.title,
      standardRefs: parseStandardRefs(item.text),
      aiConstraints: item.constraints,
    });
  }

  const docsWithAiResults = new Set(out.map((c) => c.doc.id));
  for (const doc of targetDocs) {
    if (docsWithAiResults.has(doc.id)) continue;
    out.push(...regexCandidatesForDoc(doc, targetKindFor(doc)!));
  }

  return out;
}

// Boilerplate that shows up in almost every normative spec sentence
// (that's literally how NORMATIVE_PATTERN finds requirements in the first
// place). Two totally unrelated requirements will "share" these words
// constantly, which inflates keyword-overlap scores and — worse — gets
// surfaced in the human-facing match "reason" as if it meant something.
// This is scoped to compliance matching only; it does not touch the
// general-purpose tokenize() used elsewhere (e.g. RFI retrieval).
const GENERIC_SPEC_WORDS = new Set([
  "shall", "must", "minimum", "maximum", "required", "require", "requires",
  "requirement", "requirements", "rated", "rating", "per", "not", "less",
  "than", "exceed", "exceeding", "exceeds", "more", "least", "no",
  "exception", "exceptions", "provide", "provided", "providing", "equal",
  "approved", "system", "unit", "units", "general", "section", "part",
  "include", "includes", "including", "meet", "meets", "comply",
  "compliance", "compliant", "applicable", "specified", "spec",
  "specification", "specifications", "standard", "standards",
]);

function filterGeneric(tokens: string[]): string[] {
  return tokens.filter((t) => !GENERIC_SPEC_WORDS.has(t));
}

function overlapScore(a: string[], b: Set<string>): number {
  let score = 0;
  for (const t of filterGeneric(a)) {
    if (b.has(t)) score += 1;
    else if (Array.from(b).some((bt) => bt.includes(t) || t.includes(bt))) score += 0.4;
  }
  return score;
}

/** Words in both the requirement and the target passage, longest/most distinctive first. Generic spec boilerplate is excluded — it's never a meaningful reason for a match. */
function sharedTokens(qTokens: string[], cTokens: string[], max = 3): string[] {
  const cSet = new Set(filterGeneric(cTokens));
  const shared = Array.from(new Set(filterGeneric(qTokens))).filter((t) => t.length > 3 && cSet.has(t));
  return shared.sort((a, b) => b.length - a.length).slice(0, max);
}

export interface MatchResult {
  candidate: Candidate;
  /** 0-100 */
  confidence: number;
  reason: string;
  /** How the match was found. "standard"/"parameter" mean the requirement and candidate were confirmed to be about the same normalized parameter/standard family — safe to run a deterministic numeric/rule compare. "semantic"/"keyword" are passage-level fallbacks — the candidate is the closest-sounding text found, not a confirmed same-parameter match. */
  method: "standard" | "parameter" | "semantic" | "keyword";
}

const VECTOR_MATCH_THRESHOLD = 0.55; // floor — below this we don't even consider it a candidate
const STOPWORDS = new Set([
  "the","a","an","of","for","to","in","on","and","or","shall","must","be","is","are","with","at","by",
  "this","that","not","less","than","minimum","maximum","provide","required","include","includes",
]);

/** Tokenizes a short subject phrase into meaningful words for overlap scoring — deliberately simpler than the full tokenize() used elsewhere (no need for the RFI-specific tuning), since subjects are short ("battery design life", "delivery lead time"), not full sentences. */
function subjectTokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w))
  );
}

/** Conservative word-overlap score (0-1) between two subject phrases — the zero-cost first pass for matching dynamically extracted subjects that have no fixed vocabulary to key off of. Normalized by the LARGER token set so a short, generic subject ("support") can't cheaply claim a full match against a longer, more specific one ("technical support period"). */
function subjectOverlapScore(a: string, b: string): number {
  const ta = subjectTokens(a);
  const tb = subjectTokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.max(ta.size, tb.size);
}

const SUBJECT_MATCH_THRESHOLD = 0.34; // roughly "shares at least 1 of ~3 meaningful words" — deliberately loose, since AI-generated subject phrasing varies ("battery design life" vs "design life") more than a fixed vocabulary key would

const STRONG_VECTOR_THRESHOLD = 0.68; // above this, trust the embedding on its own
const KEYWORD_MATCH_THRESHOLD = 1.2;

/**
 * Finds the best-matching target passage for a requirement.
 *
 * Matching runs in stages, most specific first:
 *  1. Standard family (IEC/UL/NFPA/...) — if the requirement cites a
 *     standard, only candidates citing the same family are eligible.
 *  2. Exact normalized-parameter key (regex vocabulary) — "design-life"
 *     only matches "design-life". Cheap and precise whenever it fires, but
 *     only covers the fixed vocabulary in PARAMETER_DEFS.
 *  2.5. Dynamic subject overlap — the AI-extracted constraint subjects on
 *     both sides, compared with no fixed vocabulary at all. This is what
 *     lets matching generalize to any domain (HVAC, civil, procurement,
 *     IT, ...), not just the parameters PARAMETER_DEFS happens to know
 *     about.
 *  3. Passage-level fallback (semantic embedding, then lexical overlap) —
 *     used only when none of the above found anything. Marked with a
 *     method that tells the caller this is the closest-sounding text, not
 *     a confirmed same-subject match.
 */
async function matchRequirement(
  requirementText: string,
  requirementEmbedding: number[] | null,
  candidates: Candidate[],
  requirementParameterKey: string | null,
  requirementStandardRefs: StandardRef[],
  requirementSubjects: string[] = []
): Promise<MatchResult | null> {
  if (candidates.length === 0) return null;
  const qTokens = tokenize(requirementText);

  // Stage 1 — standard family.
  if (requirementStandardRefs.length > 0) {
    const families = new Set(requirementStandardRefs.map((r) => r.family));
    const sameFamily = candidates.filter((c) => c.standardRefs.some((r) => families.has(r.family)));
    if (sameFamily.length > 0) {
      const best =
        sameFamily.length === 1
          ? sameFamily[0]
          : sameFamily.reduce((a, b) => (overlapScore(qTokens, new Set(b.tokens)) > overlapScore(qTokens, new Set(a.tokens)) ? b : a));
      return {
        candidate: best,
        confidence: 95,
        reason: `Matched on standard family "${Array.from(families).join(", ")}" — compared against vendor's Standards & Testing section`,
        method: "standard",
      };
    }
  }

  // Stage 2 — exact normalized parameter key.
  if (requirementParameterKey) {
    const sameKey = candidates.filter((c) => c.parameterKey === requirementParameterKey);
    if (sameKey.length > 0) {
      const best =
        sameKey.length === 1
          ? sameKey[0]
          : sameKey.reduce((a, b) => (overlapScore(qTokens, new Set(b.tokens)) > overlapScore(qTokens, new Set(a.tokens)) ? b : a));
      return {
        candidate: best,
        confidence: 95,
        reason: `Matched on normalized parameter "${best.parameterLabel}"`,
        method: "parameter",
      };
    }
  }

  // Stage 2.5 — dynamic subject overlap (AI-extracted, no fixed vocabulary).
  if (requirementSubjects.length > 0) {
    let bestSubjCandidate: Candidate | null = null;
    let bestSubjScore = 0;
    for (const c of candidates) {
      if (!c.aiConstraints || c.aiConstraints.length === 0) continue;
      for (const reqSubject of requirementSubjects) {
        for (const evidenceConstraint of c.aiConstraints) {
          const score = subjectOverlapScore(reqSubject, evidenceConstraint.subject);
          if (score > bestSubjScore) {
            bestSubjScore = score;
            bestSubjCandidate = c;
          }
        }
      }
    }
    if (bestSubjCandidate && bestSubjScore >= SUBJECT_MATCH_THRESHOLD) {
      return {
        candidate: bestSubjCandidate,
        confidence: Math.round(60 + bestSubjScore * 35),
        reason: `Matched on dynamically extracted subject (${Math.round(bestSubjScore * 100)}% overlap)`,
        // Reuses the "parameter" trust tier — a confirmed same-subject
        // match is safe for deterministic comparison either way, whether
        // the subject came from the fixed vocabulary or the AI extraction.
        method: "parameter",
      };
    }
  }

  // Stage 3 — passage-level fallback (previous behavior, unchanged logic).
  let best: Candidate | null = null;
  let bestScore = 0;
  let bestIsVector = false;

  for (const c of candidates) {
    if (requirementEmbedding && c.embedding) {
      const sim = cosineSimilarity(requirementEmbedding, c.embedding);
      if (sim >= VECTOR_MATCH_THRESHOLD && sim > bestScore) {
        bestScore = sim;
        best = c;
        bestIsVector = true;
      }
    }
  }

  if (bestIsVector && best && bestScore < STRONG_VECTOR_THRESHOLD) {
    // Moderate-confidence semantic match — only trust it if there's at
    // least one real, distinctive shared term. Otherwise this is likely
    // two passages that merely sound alike because they're both spec
    // boilerplate (same document type, same normative phrasing) rather
    // than actually being about the same requirement.
    const corroboration = sharedTokens(qTokens, best.tokens);
    if (corroboration.length === 0) {
      best = null;
      bestScore = 0;
      bestIsVector = false;
    }
  }

  // Keyword pass runs whenever the vector pass didn't produce a trusted
  // match — either no embeddings were available, or the vector match was
  // rejected above for lacking corroboration.
  if (!bestIsVector && qTokens.length > 0) {
    for (const c of candidates) {
      const score = overlapScore(qTokens, new Set(c.tokens));
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
  }

  if (!best) return null;
  if (bestIsVector) {
    const shared = sharedTokens(qTokens, best.tokens);
    return {
      candidate: best,
      confidence: Math.round(Math.min(1, bestScore) * 100),
      reason:
        shared.length > 0
          ? `Semantic match (${Math.round(bestScore * 100)}% similarity) — shares ${shared.join(", ")}`
          : `Semantic match via embeddings (${Math.round(bestScore * 100)}% similarity), no exact keyword overlap`,
      method: "semantic",
    };
  }
  if (bestScore < KEYWORD_MATCH_THRESHOLD) return null;
  const shared = sharedTokens(qTokens, best.tokens);
  return {
    candidate: best,
    // Keyword overlap score is unbounded above ~1.2; scale into a rough
    // 0-100 confidence band rather than claiming false precision.
    confidence: Math.round(Math.min(1, bestScore / 4) * 100),
    reason: shared.length > 0 ? `Keyword match — shares ${shared.join(", ")}` : "Keyword overlap match",
    method: "keyword",
  };
}

// ---------------------------------------------------------------------------
// Comparison + severity classification
// ---------------------------------------------------------------------------

const LIFE_SAFETY_PATTERN = /ground|bond|fire|suppression|egress|structural|load|seismic|fault/i;
const MIN_PATTERN = /minimum|not less than|at least|shall be at least/i;
const MAX_PATTERN = /maximum|not exceed|not to exceed|no more than/i;

function classifyNumeric(
  requirementText: string,
  specValue: ParsedValue | null,
  targetValue: ParsedValue | null
): { status: ComplianceStatus; severity: Severity; note: string; comparisonConfidence: number } {
  if (!specValue || !targetValue) {
    return {
      status: "Needs Review",
      severity: "Info",
      note: "A matching passage was found, but no comparable measured value could be extracted from it — needs manual review.",
      comparisonConfidence: 30,
    };
  }
  if (specValue.unit !== targetValue.unit) {
    return {
      status: "Needs Review",
      severity: "Info",
      note: `Units differ (spec: ${specValue.unit}, target: ${targetValue.unit}) — needs manual review.`,
      comparisonConfidence: 55,
    };
  }

  const isLifeSafety = LIFE_SAFETY_PATTERN.test(requirementText);
  const pctDiff = specValue.number === 0 ? 0 : Math.abs(targetValue.number - specValue.number) / Math.abs(specValue.number);

  let deviates = false;
  const hasExplicitDirection = MIN_PATTERN.test(requirementText) || MAX_PATTERN.test(requirementText);
  if (MIN_PATTERN.test(requirementText)) deviates = targetValue.number < specValue.number;
  else if (MAX_PATTERN.test(requirementText)) deviates = targetValue.number > specValue.number;
  else deviates = pctDiff > 0.02;

  // Same equipment/parameter/unit + an explicit min/max direction in the
  // requirement text is the strongest case; falling back to a bare percent
  // threshold (no explicit direction) is somewhat weaker.
  const baseConfidence = hasExplicitDirection ? 92 : 78;

  if (!deviates) {
    return {
      status: "Compliant",
      severity: "Info",
      note: "Matched value meets the requirement (same parameter and unit).",
      comparisonConfidence: baseConfidence,
    };
  }

  let severity: Severity;
  if (isLifeSafety || pctDiff > 0.15) severity = "Critical";
  else if (pctDiff > 0.05 || specValue.unit === "AWG") severity = "Major";
  else severity = "Minor";

  return {
    status: "Deviation",
    severity,
    note: `Target value (${targetValue.raw}) does not meet the spec requirement (${specValue.raw}).`,
    comparisonConfidence: baseConfidence,
  };
}

// ---------------------------------------------------------------------------
// Structured-constraint comparison (AI-extracted, domain-agnostic) — the
// "Structured Comparison" node in the generalized architecture. Runs on the
// model's own clean operator/value/unit fields, so it works identically
// whether the subject is "battery design life", "delivery lead time", or
// "insulation resistance" — nothing here is specific to any domain.
// ---------------------------------------------------------------------------

function parseConstraintNumber(value: string): number | null {
  const cleaned = value.replace(/,/g, "");
  const m = cleaned.match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

/**
 * Compares a requirement's structured constraints against the best-matching
 * evidence constraints found on the same candidate. Each requirement
 * constraint is paired to the evidence constraint with the highest subject
 * overlap (an item can carry several constraints on different subjects, as
 * with a range like "-10°C to 50°C" — two constraints, same subject, both
 * checked). Returns null only when the requirement has no constraints at
 * all, so the caller can fall through to the qualitative path for those.
 */
function compareStructuredConstraints(
  reqConstraints: StructuredConstraint[],
  evidenceConstraints: StructuredConstraint[]
): { status: ComplianceStatus; severity: Severity; note: string; comparisonConfidence: number } | null {
  if (reqConstraints.length === 0) return null;

  const notes: string[] = [];
  let anyDeviation = false;
  let anyUnresolved = false;

  for (const rc of reqConstraints) {
    let bestEc: StructuredConstraint | null = null;
    let bestScore = 0;
    for (const ec of evidenceConstraints) {
      const score = subjectOverlapScore(rc.subject, ec.subject);
      if (score > bestScore) {
        bestScore = score;
        bestEc = ec;
      }
    }
    if (!bestEc || bestScore < 0.2) {
      anyUnresolved = true;
      notes.push(`No offered value found for "${rc.subject}"`);
      continue;
    }

    if (rc.operator === "required") {
      if (bestEc.operator === "prohibited") {
        anyDeviation = true;
        notes.push(`${rc.subject}: required, but vendor states this is not provided`);
      } else {
        notes.push(`${rc.subject}: required — offered (${bestEc.value}${bestEc.unit ? ` ${bestEc.unit}` : ""})`);
      }
      continue;
    }
    if (rc.operator === "prohibited") {
      if (bestEc.operator !== "prohibited") {
        anyDeviation = true;
        notes.push(`${rc.subject}: prohibited, but vendor states it is offered (${bestEc.value})`);
      } else {
        notes.push(`${rc.subject}: correctly not offered`);
      }
      continue;
    }

    const reqUnit = (rc.unit || "").toLowerCase().trim();
    const evUnit = (bestEc.unit || "").toLowerCase().trim();
    if (reqUnit && evUnit && normalizeUnit(reqUnit) !== normalizeUnit(evUnit)) {
      anyUnresolved = true;
      notes.push(`${rc.subject}: units differ (required ${reqUnit}, offered ${evUnit}) — needs manual review`);
      continue;
    }

    const reqNum = parseConstraintNumber(rc.value);
    const evNum = parseConstraintNumber(bestEc.value);

    if (reqNum !== null && evNum !== null) {
      let deviates = false;
      if (rc.operator === ">=") deviates = evNum < reqNum;
      else if (rc.operator === "<=") deviates = evNum > reqNum;
      else if (rc.operator === "=") deviates = evNum !== reqNum;
      if (deviates) {
        anyDeviation = true;
        notes.push(
          `${rc.subject}: required ${rc.operator} ${rc.value}${reqUnit ? ` ${reqUnit}` : ""}, offered ${bestEc.value}${evUnit ? ` ${evUnit}` : ""}`
        );
      } else {
        notes.push(`${rc.subject}: ${bestEc.value}${evUnit ? ` ${evUnit}` : ""} meets required ${rc.operator} ${rc.value}${reqUnit ? ` ${reqUnit}` : ""}`);
      }
    } else {
      // Non-numeric value (e.g. "VRLA", "Modbus TCP") — string
      // equality/containment as a best-effort deterministic check.
      const a = rc.value.toLowerCase().trim();
      const b = bestEc.value.toLowerCase().trim();
      if (rc.operator === "=" && a !== b && !b.includes(a) && !a.includes(b)) {
        anyDeviation = true;
        notes.push(`${rc.subject}: required "${rc.value}", offered "${bestEc.value}"`);
      } else {
        notes.push(`${rc.subject}: offered "${bestEc.value}" matches required "${rc.value}"`);
      }
    }
  }

  const note = notes.join("; ");
  if (anyDeviation) {
    return {
      status: "Deviation",
      severity: LIFE_SAFETY_PATTERN.test(note) ? "Critical" : "Major",
      note,
      comparisonConfidence: 88,
    };
  }
  if (anyUnresolved) {
    return { status: "Needs Review", severity: "Info", note, comparisonConfidence: 45 };
  }
  return { status: "Compliant", severity: "Info", note, comparisonConfidence: 88 };
}

// ---------------------------------------------------------------------------
// Qualitative classification — for requirement types that aren't a bare
// numeric comparison (see QUALITATIVE_TYPES). Calls the server-side AI
// classifier in batches; falls back to a conservative deterministic
// heuristic (never a hard failure) if the API is unavailable, matching the
// never-throws pattern embed-client.ts already uses for embeddings.
// ---------------------------------------------------------------------------

interface QualitativeItem {
  id: number;
  requirementText: string;
  requirementType: string;
  targetSnippet: string;
  targetKind: string;
}

interface QualitativeResult {
  id: number;
  status: "Compliant" | "Deviation" | "Needs Review";
  severity: Severity;
  note: string;
  confidence: number;
}

/** Never throws — returns null on any failure (missing key, network error, bad response) so callers can fall back deterministically. */
async function classifyQualitativeBatch(items: QualitativeItem[]): Promise<QualitativeResult[] | null> {
  if (items.length === 0) return [];
  try {
    const res = await fetch("/api/compliance/classify-qualitative", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: QualitativeResult[] };
    return data.results ?? null;
  } catch {
    return null;
  }
}

// "non-" as a negation trigger is meant to catch phrasing like "non-compliant"
// or "non-conforming" — but it also matches inside ordinary compound
// adjectives like "non-condensing" or "non-flammable" that describe a
// product attribute, not a negation of the requirement. Excluding those
// specific compounds avoids a false Deviation on requirements like
// "RH 5-95% non-condensing", which is a normal environmental spec, not a
// disclaimer.
const NEGATION_PATTERN =
  /\b(not|no|without|excluding|except|fails? to|does not|did not)\b|\bnon-(?!condensing|flammable|corrosive|toxic|hazardous|conductive)\w*/i;

/**
 * Low-confidence fallback used only when the AI classifier is unavailable
 * (no API key configured, network error, etc). Deliberately conservative:
 * it leans on keyword overlap and negation as weak signals and keeps
 * confidence low enough that a reviewer knows this was not a real semantic
 * read of the passage.
 */
function classifyQualitativeDeterministic(
  requirementText: string,
  targetSnippet: string
): { status: ComplianceStatus; severity: Severity; note: string; comparisonConfidence: number } {
  const qTokens = tokenize(requirementText);
  const tTokens = tokenize(targetSnippet);
  const score = overlapScore(qTokens, new Set(tTokens));
  const negated = NEGATION_PATTERN.test(targetSnippet);
  const isLifeSafety = LIFE_SAFETY_PATTERN.test(requirementText);

  if (negated && score >= 1) {
    return {
      status: "Deviation",
      severity: isLifeSafety ? "Critical" : "Major",
      note: "AI classification unavailable — matched passage contains a negation near terms shared with the requirement (deterministic fallback, low confidence). Needs manual confirmation.",
      comparisonConfidence: 35,
    };
  }
  if (score >= 2) {
    return {
      status: "Compliant",
      severity: "Info",
      note: "AI classification unavailable — matched passage shares strong keyword overlap with the requirement (deterministic fallback, low confidence).",
      comparisonConfidence: 40,
    };
  }
  return {
    status: "Needs Review",
    severity: "Info",
    note: "AI classification unavailable and no deterministic signal was strong enough to decide — needs manual review.",
    comparisonConfidence: 25,
  };
}

// ---------------------------------------------------------------------------
// Change impact — diff two runs' checks (e.g. after a target/reference doc
// gets a new revision) to see what got resolved, what got introduced, and
// what's unchanged. Matched by (spec doc + requirement text) rather than
// check.id, since check.id embeds the target doc id, which is exactly what
// changes between revisions. A requirement whose wording changed between
// revisions won't match and is treated as new — matching by exact text is a
// deliberate simplification, not a guess at semantic equivalence.
// ---------------------------------------------------------------------------

function requirementKey(c: ComplianceCheck): string {
  return `${c.spec.docId}::${c.requirementText}`;
}

const ISSUE_STATUSES = new Set<ComplianceStatus>(["Deviation", "Not Demonstrated"]);

export function diffRuns(oldChecks: ComplianceCheck[], newChecks: ComplianceCheck[]): RunChangeSummary {
  const oldByKey = new Map(oldChecks.map((c) => [requirementKey(c), c]));
  const newByKey = new Map(newChecks.map((c) => [requirementKey(c), c]));

  let resolved = 0;
  let introduced = 0;
  let unchanged = 0;
  const details: RunChangeDetail[] = [];

  for (const [key, oldC] of oldByKey) {
    const newC = newByKey.get(key);
    if (!newC) continue; // requirement not present in the new scan (e.g. reference doc restructured) — not counted either way
    const wasIssue = ISSUE_STATUSES.has(oldC.status);
    const isIssue = ISSUE_STATUSES.has(newC.status);
    if (wasIssue && !isIssue) {
      resolved++;
      details.push({ requirementText: oldC.requirementText, kind: "resolved", before: oldC.status, after: newC.status });
    } else if (!wasIssue && isIssue) {
      introduced++;
      details.push({ requirementText: newC.requirementText, kind: "introduced", before: oldC.status, after: newC.status });
    } else if (oldC.status !== newC.status) {
      details.push({ requirementText: newC.requirementText, kind: "changed", before: oldC.status, after: newC.status });
      unchanged++;
    } else {
      unchanged++;
    }
  }

  for (const [key, newC] of newByKey) {
    if (oldByKey.has(key)) continue;
    if (ISSUE_STATUSES.has(newC.status)) {
      introduced++;
      details.push({ requirementText: newC.requirementText, kind: "introduced", after: newC.status });
    }
  }

  return { resolved, introduced, unchanged, details: details.slice(0, 200) };
}

// ---------------------------------------------------------------------------
// Full scan
// ---------------------------------------------------------------------------

export interface ScanProgress {
  done: number;
  total: number;
}

const REQUIREMENT_BATCH_SIZE = 50;

/**
 * Runs a full compliance scan across every requirement in every spec doc —
 * no cap. Processes requirements in batches of REQUIREMENT_BATCH_SIZE so a
 * large spec (hundreds of requirements) reports progress and stays
 * responsive instead of blocking, and so requirement embeddings can be
 * fetched as batched API calls rather than one request per sentence.
 */
export async function runComplianceScan(
  documents: KbDocument[],
  onProgress?: (progress: ScanProgress) => void
): Promise<ComplianceCheck[]> {
  const specDocs = documents.filter((d) => SPEC_CLASSIFICATIONS.has(d.classification));
  const candidates = await candidatesFor(documents);
  const checks: ComplianceCheck[] = [];

  const allRequirements = await extractRequirementsHybrid(specDocs);
  const total = allRequirements.length;
  const haveEmbeddedCandidates = candidates.some((c) => !!c.embedding);

  for (let i = 0; i < allRequirements.length; i += REQUIREMENT_BATCH_SIZE) {
    const batch = allRequirements.slice(i, i + REQUIREMENT_BATCH_SIZE);

    // Only pay for requirement embeddings when there's at least one
    // embedded candidate to match against — otherwise keyword matching is
    // the only usable signal anyway.
    let batchEmbeddings: (number[] | null)[] = batch.map(() => null);
    if (haveEmbeddedCandidates) {
      const { embeddings } = await embedTexts(
        batch.map((b) => b.req.text),
        "RETRIEVAL_QUERY"
      );
      batchEmbeddings = embeddings;
    }

    // Pass 1: match every requirement in the batch, classify its schema
    // type, and settle the numeric/unmatched ones immediately. Requirements
    // that matched a passage but are qualitative (not a bare numeric
    // comparison) are collected for a single batched AI call below, instead
    // of one round trip per requirement.
    interface PendingCheck {
      specDoc: KbDocument;
      req: ExtractedRequirement;
      requirementType: RequirementType;
      match: MatchResult | null;
      specValue: ParsedValue | null;
      targetValue: ParsedValue | null;
      resolved?: { status: ComplianceStatus; severity: Severity; note: string; comparisonConfidence: number; assessmentMethod: "Deterministic" | "AI" | "Unmatched" };
    }

    const pending: PendingCheck[] = [];
    const qualitativeQueue: { pendingIndex: number; item: QualitativeItem }[] = [];

    for (let j = 0; j < batch.length; j++) {
      const { specDoc, req } = batch[j];
      const requirementSubjects = (req.aiConstraints ?? []).map((c) => c.subject);
      const match = await matchRequirement(
        req.text,
        batchEmbeddings[j],
        candidates,
        req.parameterKey,
        req.standardRefs,
        requirementSubjects
      );
      const requirementType = classifyRequirementType(req.text);
      const specValue = parseValue(req.text);
      const targetValue = match ? parseValue(match.candidate.text) : null;

      // A "parameter" or "standard" method match means the requirement and
      // the candidate were confirmed to be about the same normalized thing
      // — safe to compare their values directly. A "semantic"/"keyword"
      // match is only a passage-level guess. If the requirement names a
      // known parameter but the best passage found is confirmed (via its
      // own parameterKey) to be about a *different* known parameter, that's
      // not an ambiguous case for the LLM to guess at — it's evidence that
      // the real answer wasn't found, and pretending otherwise is exactly
      // how an IEC requirement previously got compared against a nearby
      // temperature value.
      const parameterConfirmed = !!match && (match.method === "standard" || match.method === "parameter");
      const parameterMismatch =
        !!match &&
        !parameterConfirmed &&
        !!req.parameterKey &&
        !!match.candidate.parameterKey &&
        req.parameterKey !== match.candidate.parameterKey;

      const entry: PendingCheck = { specDoc, req, requirementType, match, specValue, targetValue };

      if (!match) {
        // No passage cleared the match threshold anywhere — this is
        // genuinely "no evidence found", not an ambiguous judgment call,
        // so it gets its own status rather than being folded into Needs
        // Review.
        entry.resolved = {
          status: "Not Demonstrated",
          severity: LIFE_SAFETY_PATTERN.test(req.text) ? "Major" : "Minor",
          note: "No matching passage was found in any indexed PO, shop drawing, or vendor submittal — no evidence to evaluate against.",
          comparisonConfidence: 0,
          assessmentMethod: "Unmatched",
        };
      } else if (parameterMismatch) {
        entry.resolved = {
          status: "Needs Review",
          severity: "Info",
          note: `No vendor passage addressing "${req.parameterLabel}" was found. The closest passage found instead discusses "${match.candidate.parameterLabel}" — flagged for manual review rather than compared automatically.`,
          comparisonConfidence: 20,
          assessmentMethod: "Deterministic",
        };
      } else if (req.aiConstraints && req.aiConstraints.length > 0 && match.candidate.aiConstraints && match.candidate.aiConstraints.length > 0) {
        // Deterministic comparison over the AI's own clean structured
        // fields — the generalized, domain-agnostic counterpart to the
        // standards/numeric branches below. Preferred whenever both sides
        // went through AI extraction.
        const r = compareStructuredConstraints(req.aiConstraints, match.candidate.aiConstraints)!;
        entry.resolved = { ...r, assessmentMethod: "Deterministic" };
      } else if (req.standardRefs.length > 0 && match.candidate.standardRefs.length > 0) {
        // Deterministic rule-based comparison: every required standard part
        // must appear in the vendor's declared parts for the same family.
        const r = classifyStandardRefs(req.standardRefs, match.candidate.standardRefs);
        entry.resolved = { ...r, assessmentMethod: "Deterministic" };
      } else if (specValue && !QUALITATIVE_TYPES.has(requirementType) && (parameterConfirmed || !req.parameterKey)) {
        // Numeric/rating requirement with a parseable spec-side value, and
        // either the match is confirmed same-parameter or the requirement
        // isn't in the known parameter vocabulary at all (in which case a
        // parameter-mismatch can't be detected either way) — deterministic
        // comparison.
        const r = classifyNumeric(req.text, specValue, targetValue);
        entry.resolved = { ...r, assessmentMethod: "Deterministic" };
      } else {
        // Qualitative requirement type, a numeric-looking sentence with no
        // parseable value, or a known-parameter requirement whose match
        // came only from the passage-level fallback (not confirmed
        // same-parameter) — queue for AI classification against the
        // matched passage rather than trusting a raw value diff.
        qualitativeQueue.push({
          pendingIndex: pending.length,
          item: {
            id: pending.length,
            requirementText: req.text,
            requirementType,
            targetSnippet: match.candidate.text,
            targetKind: match.candidate.kind,
          },
        });
      }

      pending.push(entry);
    }

    // Pass 2: resolve the qualitative queue in one batched call, falling
    // back to the deterministic heuristic per-item if the AI call fails
    // outright (never throws) or omits an item.
    if (qualitativeQueue.length > 0) {
      const aiResults = await classifyQualitativeBatch(qualitativeQueue.map((q) => q.item));
      const aiById = new Map((aiResults ?? []).map((r) => [r.id, r]));
      for (const q of qualitativeQueue) {
        const entry = pending[q.pendingIndex];
        const ai = aiById.get(q.item.id);
        if (ai) {
          entry.resolved = {
            status: ai.status,
            severity: ai.severity,
            note: ai.note,
            comparisonConfidence: ai.confidence,
            assessmentMethod: "AI",
          };
        } else {
          const fallback = classifyQualitativeDeterministic(q.item.requirementText, q.item.targetSnippet);
          entry.resolved = { ...fallback, assessmentMethod: "Deterministic" };
        }
      }
    }

    for (const entry of pending) {
      const { specDoc, req, requirementType, match, specValue, targetValue, resolved } = entry;
      const { status, severity, note, comparisonConfidence, assessmentMethod } = resolved!;

      const spec: CompliancePassage = {
        docId: req.docId,
        title: req.docTitle,
        docType: req.docType,
        page: req.page,
        snippet: req.text,
        fullText: req.fullText,
        clauseId: req.clauseId,
      };

      checks.push({
        id: `${specDoc.id}::${match?.candidate.doc.id ?? "unmatched"}::${checks.length}`,
        requirementText: req.text,
        parameterLabel: req.parameterLabel,
        requirementType,
        discipline: specDoc.metadata["Discipline"] ?? "General",
        spec,
        target: match
          ? {
              docId: match.candidate.doc.id,
              title: match.candidate.doc.name,
              docType: match.candidate.doc.classification,
              page: match.candidate.page,
              snippet: trimSnippet(match.candidate.text),
              fullText: match.candidate.text,
              kind: match.candidate.kind,
            }
          : null,
        specValue,
        targetValue,
        status,
        severity,
        note,
        matchConfidence: match?.confidence ?? 0,
        matchReason: match?.reason ?? "No passage cleared the match threshold in any indexed PO, shop drawing, or submittal.",
        comparisonConfidence,
        assessmentMethod,
      });
    }

    onProgress?.({ done: Math.min(i + REQUIREMENT_BATCH_SIZE, total), total });
  }

  // Surface deviations first, then no-evidence, then needs-review, then compliant.
  const rank: Record<ComplianceStatus, number> = {
    Deviation: 0,
    "Not Demonstrated": 1,
    "Needs Review": 2,
    Compliant: 3,
  };
  checks.sort((a, b) => rank[a.status] - rank[b.status] || severityWeight[b.severity] - severityWeight[a.severity]);
  return checks;
}

function trimSnippet(text: string, maxLen = 220): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= maxLen) return t;
  const cut = t.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim() + "\u2026";
}

export function computeComplianceScore(checks: ComplianceCheck[]): number {
  if (checks.length === 0) return 100;
  const deductions = checks.reduce(
    (sum, c) =>
      sum +
      (c.status === "Deviation"
        ? severityWeight[c.severity]
        : c.status === "Not Demonstrated"
        ? 4
        : c.status === "Needs Review"
        ? 2
        : 0),
    0
  );
  return Math.max(0, Math.round(100 - deductions));
}

export interface ScanSummary {
  score: number;
  total: number;
  compliant: number;
  deviations: number;
  needsReview: number;
  notDemonstrated: number;
  critical: number;
  major: number;
  minor: number;
}

export function summarizeScan(checks: ComplianceCheck[]): ScanSummary {
  return {
    score: computeComplianceScore(checks),
    total: checks.length,
    compliant: checks.filter((c) => c.status === "Compliant").length,
    deviations: checks.filter((c) => c.status === "Deviation").length,
    needsReview: checks.filter((c) => c.status === "Needs Review").length,
    notDemonstrated: checks.filter((c) => c.status === "Not Demonstrated").length,
    critical: checks.filter((c) => c.severity === "Critical" && c.status === "Deviation").length,
    major: checks.filter((c) => c.severity === "Major" && c.status === "Deviation").length,
    minor: checks.filter((c) => c.severity === "Minor" && c.status === "Deviation").length,
  };
}

function deterministicReport(check: ComplianceCheck): string {
  if (!check.target) {
    return [
      `Compliance note — ${check.discipline}`,
      "",
      `Requirement: ${check.parameterLabel} — "${check.requirementText}"`,
      "",
      "No matching passage was found in any indexed PO, shop drawing, or vendor submittal (status: NOT DEMONSTRATED). Recommend confirming the relevant document has been ingested through Module 1, or routing to the discipline engineer for manual verification.",
    ].join("\n");
  }
  const resultLine =
    check.status === "Deviation"
      ? `Result: DEVIATION (${check.severity}). ${check.note}`
      : check.status === "Needs Review"
      ? `Result: NEEDS REVIEW. ${check.note}`
      : check.status === "Not Demonstrated"
      ? `Result: NOT DEMONSTRATED. ${check.note}`
      : `Result: COMPLIANT. ${check.note}`;
  return [
    `Compliance note — ${check.discipline}`,
    "",
    `Requirement: ${check.parameterLabel} — "${check.requirementText}"`,
    `Source: ${check.spec.clauseId ? `Clause ${check.spec.clauseId}, ` : ""}${check.spec.title} (${check.spec.page})`,
    "",
    `Checked against: ${check.target.title} (${check.target.kind}, ${check.target.page})`,
    `Found: "${check.target.snippet}"`,
    `Assessment method: ${check.assessmentMethod}`,
    "",
    resultLine,
  ].join("\n");
}

export { deterministicReport };
