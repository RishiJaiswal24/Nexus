import { DocType } from "@/lib/ingestion-data";

interface ClassRule {
  label: string;
  keywords: RegExp[];
  filenameHints: RegExp[];
}

// Weighted keyword rules. Each matching keyword/filename hint adds points;
// the highest-scoring class wins. This is a transparent, inspectable
// classifier — no black box — which is the right trade-off for a frontend
// that has no model-serving backend to call out to.
const CLASS_RULES: ClassRule[] = [
  {
    label: "Specification",
    keywords: [
      /spec(ification)? section/i,
      /\bdivision \d{2}\b/i,
      /part\s+[123]\s*[-–—]?\s*(general|products|execution)/i,
      /\btechnical specification(s)?\b/i,
      /\bspecification(s)?\b/i,
      /ups\b/i,
      /generator/i,
      /switchgear/i,
      /battery/i,
      /technical requirements/i,
      /scope of work/i,
    ],
    filenameHints: [/spec/i],
  },
  {
    label: "Purchase Order",
    keywords: [/purchase order/i, /\bP\.?O\.?\s*(number|#|no\.?)/i, /unit price/i, /ship(ped)? to/i],
    filenameHints: [/\bpo[-_]?\d/i, /purchase[-_ ]?order/i],
  },
  {
    label: "Shop Drawing",
    keywords: [/shop drawing/i, /submitted for (review|approval)/i, /drawing no\.?/i, /sheet \d+ of \d+/i],
    filenameHints: [/\bsd[-_]?[a-z]{0,3}[-_]?\d/i, /shop[-_ ]?dwg/i],
  },
  {
    label: "Submittal",
    keywords: [/submittal/i, /product data sheet/i, /approved as noted/i, /reviewed by (contractor|engineer)/i],
    filenameHints: [/submittal/i],
  },
  {
    label: "Meeting Minutes",
    keywords: [/meeting minutes/i, /attendees/i, /action items?/i, /owner[-\s]?architect[-\s]?contractor/i, /\boac\b/i],
    filenameHints: [/minutes/i, /\boac\b/i],
  },
  {
    label: "RFI",
    keywords: [/request for information/i, /\brfi\b/i, /response required by/i],
    filenameHints: [/\brfi[-_]?\d/i],
  },
  {
    label: "Change Order",
    keywords: [/change order/i, /cost impact/i, /schedule impact/i, /\bco[-_]?\d{2,}/i],
    filenameHints: [/change[-_ ]?order/i, /\bco[-_]?\d/i],
  },
  {
    label: "Calculation",
    keywords: [/load calc/i, /calculation/i, /per table \d/i, /ampacity/i, /derate/i, /safety factor/i],
    filenameHints: [/calc/i],
  },
  {
    label: "Contract",
    keywords: [/this agreement/i, /general conditions/i, /indemnif/i, /liquidated damages/i, /scope of work/i],
    filenameHints: [/contract/i, /agreement/i],
  },
  {
    label: "Field Photo",
    keywords: [],
    filenameHints: [/photo/i, /img_\d/i, /site/i],
  },
  {
    label: "Vendor Datasheet",
    keywords: [/datasheet/i, /technical data sheet/i, /model no\.?/i, /catalog(ue)? number/i, /performance curve/i],
    filenameHints: [/datasheet/i, /\bds[-_]?\d/i],
  },
  {
    label: "Inspection Report",
    keywords: [/inspection report/i, /witnessed by/i, /inspected by/i, /nonconformance/i, /pass\/fail/i],
    filenameHints: [/inspection/i, /\bir[-_]?\d/i],
  },
  {
    label: "Method Statement",
    keywords: [/method statement/i, /sequence of (work|operations)/i, /safe work method/i, /risk assessment/i],
    filenameHints: [/method[-_ ]?statement/i, /\bms[-_]?\d/i],
  },
  {
    label: "Commissioning Procedure",
    keywords: [/commissioning procedure/i, /functional performance test/i, /pre-?functional/i, /start-?up procedure/i],
    filenameHints: [/commissioning/i, /cx[-_ ]?proc/i],
  },
  {
    label: "Material Approval",
    keywords: [/material approval/i, /material submittal/i, /request for approval of material/i, /\bmar\b/i],
    filenameHints: [/\bmar[-_]?\d/i, /material[-_ ]?approval/i],
  },
  {
    label: "Quality Checklist",
    keywords: [/quality checklist/i, /inspection and test plan/i, /\bitp\b/i, /checklist/i, /hold point/i],
    filenameHints: [/checklist/i, /\bitp[-_]?\d/i],
  },
  {
    label: "BoQ",
    keywords: [/bill of quantities/i, /\bboq\b/i, /unit rate/i, /quantity take-?off/i],
    filenameHints: [/\bboq\b/i],
  },
  {
    label: "Schedule",
    keywords: [/critical path/i, /baseline schedule/i, /activity id/i, /\bwbs\b/i, /gantt/i],
    filenameHints: [/schedule/i, /\.xer$/i],
  },
  {
    label: "Drawing",
    keywords: [/drawing no\.?/i, /sheet \d+ of \d+/i, /scale\s*[:=]/i, /revision block/i],
    filenameHints: [/\bdwg\b/i, /\ba-?\d{3}\b/i],
  },
];

const DISCIPLINE_KEYWORDS: { discipline: string; pattern: RegExp }[] = [
  { discipline: "Electrical", pattern: /\b(electrical|switchgear|panelboard|conduit|grounding|bonding|ampacity|voltage|ups\b)/i },
  { discipline: "Mechanical", pattern: /\b(mechanical|chiller|hvac|ductwork|crac|crah|cooling tower)/i },
  { discipline: "Structural", pattern: /\b(structural|rebar|footing|load rating|beam|column line|raised floor)/i },
  { discipline: "Plumbing", pattern: /\b(plumbing|piping|domestic water|sanitary|backflow)/i },
  { discipline: "Fire Protection", pattern: /\b(fire protection|sprinkler|fm-?200|clean agent|fire alarm)/i },
  { discipline: "Civil", pattern: /\b(civil|grading|stormwater|erosion control|site utilities)/i },
];

export function classifyDocument(
  text: string,
  filename: string,
  type: DocType
): { classification: string; confidence: number } {
  let bestLabel = "Unclassified";
  let bestScore = 0;

  // A document's own title/header is the strongest classification signal it
  // can give — much stronger than an incidental keyword appearing somewhere
  // in the body (e.g. a spec that references a "product data sheet"
  // requirement shouldn't outscore a spec that titles itself "TECHNICAL
  // SPECIFICATION"). Weight hits found in the first ~500 chars higher.
  const titleArea = text.slice(0, 500);
  if (
    /technical specification/i.test(titleArea) ||
    /technical specification/i.test(filename)
){
    return {
        classification:"Specification",
        confidence:99
    };
}

  for (const rule of CLASS_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (kw.test(titleArea)) score += 6;
      else if (kw.test(text)) score += 3;
    }
    for (const hint of rule.filenameHints) {
      if (hint.test(filename)) score += 8;
    }
    if (score > bestScore) {
      bestScore = score;
      bestLabel = rule.label;
    }
  }

  if (bestScore === 0) {
    // Fall back to a coarse guess from file type alone.
    if (type === "Excel") bestLabel = "Spreadsheet / Data";
    else if (type === "Image") bestLabel = "Field Photo";
    else bestLabel = "General Document";
    bestScore = 1;
  }

  // Confidence: scale raw score into a believable 55-99% band. More distinct
  // keyword/filename hits -> higher confidence, capped so it never claims
  // certainty a keyword match alone can't justify.
  const confidence = Math.max(55, Math.min(99, 55 + bestScore * 6));

  return { classification: bestLabel, confidence };
}

export function extractMetadata(
  text: string,
  filename: string,
  type: DocType,
  classification: string
): Record<string, string> {
  const meta: Record<string, string> = {};

  const specSection = text.match(/\b(\d{2}\s\d{2}\s\d{2})\b/);
  if (specSection) meta["Spec section"] = specSection[1];

  const poNumber = text.match(/\bP\.?O\.?[-\s#]*?(\d{4,7})\b/i) ?? filename.match(/\bPO[-_]?(\d{4,7})\b/i);
  if (poNumber) meta["PO number"] = `PO-${poNumber[1]}`;

  const drawingNo = text.match(/\b(SD-[A-Z]{1,3}-\d{3,5})\b/i) ?? filename.match(/\b(SD-[A-Z]{1,3}-\d{3,5})\b/i);
  if (drawingNo) meta["Drawing no."] = drawingNo[1].toUpperCase();

  const revision = text.match(/\bRev(?:ision)?\.?\s*([A-Z0-9]{1,3})\b/i);
  if (revision) meta["Revision"] = `Rev. ${revision[1].toUpperCase()}`;

  const dollarMatches = text.match(/\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?/g);
  if (dollarMatches && dollarMatches.length > 0) {
    const largest = dollarMatches.reduce((max, cur) => {
      const num = parseFloat(cur.replace(/[$,\s]/g, ""));
      const maxNum = parseFloat(max.replace(/[$,\s]/g, ""));
      return num > maxNum ? cur : max;
    });
    meta["Value"] = largest.replace(/\s+/, "");
  }

  const dateMatch = text.match(
    /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}\b/
  ) ?? text.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (dateMatch) meta["Date referenced"] = dateMatch[0];

  for (const { discipline, pattern } of DISCIPLINE_KEYWORDS) {
    if (pattern.test(text) || pattern.test(filename)) {
      meta["Discipline"] = discipline;
      break;
    }
  }

 
  const vendorMatch = text.match(
  /(?:vendor|supplier|manufacturer)\s*[:\-]\s*([A-Z][A-Za-z0-9&.,\- ]{2,40})/i
);

if (vendorMatch)
    meta["Vendor"] = vendorMatch[1].trim();
  const equipment = text.match(
  /\b(UPS|Generator|Transformer|Switchgear|Battery(?:\s+Bank)?|Panelboard|CRAC|CRAH|Chiller|Pump|Cooling Tower)\b/i
);

if (equipment) {
  meta["Equipment"] = equipment[1];
}
const manufacturer = text.match(
  /(?:manufacturer|make|brand)\s*[:\-]\s*([A-Za-z0-9&.,\- ]{2,50})/i
);

if (manufacturer) {
  meta["Manufacturer"] = manufacturer[1].trim();
}
const voltage = text.match(
  /\b(\d+(?:\.\d+)?)\s*(kV|V)\b/i
);

if (voltage) {
  meta["Voltage"] = `${voltage[1]} ${voltage[2].toUpperCase()}`;
}
const frequency = text.match(
  /\b(50|60)\s*Hz\b/i
);

if (frequency) {
  meta["Frequency"] = `${frequency[1]} Hz`;
}
const kva = text.match(
  /\b(\d+(?:\.\d+)?)\s*kVA\b/i
);

if (kva) {
  meta["Rating"] = `${kva[1]} kVA`;
}
const current = text.match(
  /\b(\d+(?:\.\d+)?)\s*A(?:mp(?:ere)?s?)?\b/i
);
if (current) {
  meta["Current"] = `${current[1]} A`;
}
const model = text.match(
  /(?:model(?:\s*no\.?)?|model number)\s*[:\-]?\s*([A-Za-z0-9\-_/]+)/i
);
if (model) {
  meta["Model Number"] = model[1];
}
const serial = text.match(
  /(?:serial(?:\s*no\.?)?|serial number)\s*[:\-]?\s*([A-Za-z0-9\-_/]+)/i
);
if (serial) {

  meta["Serial Number"] = serial[1];
}
const standard = text.match(
  /\b(IEC\s*\d+|IEEE\s*\d+|IS\s*\d+|ISO\s*\d+|NFPA\s*\d+|ASHRAE\s*\d+)\b/i
);

if (standard) {
  meta["Standard"] = standard[1];
}
  if (classification === "Meeting Minutes") {
    const attendees = text.match(/attendees?\s*[:\-]?\s*(\d{1,3})/i);
    if (attendees) meta["Attendees"] = attendees[1];
    const actionItems = (text.match(/action item/gi) || []).length;
    if (actionItems) meta["Action items"] = String(actionItems);
  }

  if (Object.keys(meta).length === 0) {
    meta["Status"] = text.trim()
      ? "Indexed \u2014 no structured fields detected"
      : "Indexed \u2014 no extractable text found";
  }

  return meta;
}
