import { DocType } from "@/lib/ingestion-data";

export interface ExtractionResult {
  text: string;
  pages: number;
  extra: Record<string, string>;
  warning?: string;
}

// Below this many non-whitespace characters per rendered page, a page is
// treated as image-only (scanned) rather than a text PDF — real text PDFs
// run into the hundreds/thousands of characters per page even when sparse.
const SCANNED_PAGE_CHAR_THRESHOLD = 30;

/** Renders one PDF page to a canvas and OCRs it with Tesseract. */
async function ocrPdfPage(
  page: import("pdfjs-dist").PDFPageProxy,
  worker: import("tesseract.js").Worker
): Promise<string> {
  const viewport = page.getViewport({ scale: 2 }); // upscale for OCR accuracy
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  const { data } = await worker.recognize(canvas);
  return data.text.trim();
}

async function extractPdf(file: File): Promise<ExtractionResult> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const buffer = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({
    data:buffer,
    standardFontDataUrl:
        "/pdfjs/standard_fonts/"
}).promise;
  const pageTexts: string[] = [];
  const scannedPageIndices: number[] = [];

  // Pass 1: real text-layer extraction, per page.
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pageTexts.push(pageText);
    if (pageText.replace(/\s/g, "").length < SCANNED_PAGE_CHAR_THRESHOLD) {
      scannedPageIndices.push(i - 1);
    }
  }

  // Pass 2: OCR fallback for pages whose text layer was empty/too sparse
  // (scanned/image-only pages) — render each to a canvas and OCR it,
  // merging the result back into that page's slot.
  let ocrWarning: string | undefined;
  if (scannedPageIndices.length > 0) {
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      for (const idx of scannedPageIndices) {
        const page = await doc.getPage(idx + 1);
        const ocrText = await ocrPdfPage(page, worker);
        if (ocrText) pageTexts[idx] = ocrText;
      }
      await worker.terminate();
    } catch {
      ocrWarning = `${scannedPageIndices.length} page(s) appear to be scanned/image-only and OCR was unavailable (likely offline) — those pages were indexed with little or no text.`;
    }
  }

  const meta = await doc.getMetadata().catch(() => null);
  const info = (meta?.info ?? {}) as Record<string, string>;

  return {
    text: pageTexts

.map((p,i)=>`──────── Page ${i+1} ────────${p}`).join("\n\n"),
    pages: doc.numPages,
    extra: {
      ...(info.Title ? { Title: String(info.Title) } : {}),
      ...(info.Author ? { Author: String(info.Author) } : {}),
      ...(info.CreationDate ? { Created: String(info.CreationDate) } : {}),
      ...(scannedPageIndices.length > 0 && !ocrWarning
        ? { "OCR applied": `${scannedPageIndices.length} of ${doc.numPages} page(s)` }
        : {}),
    },
    warning: ocrWarning,
  };
}

async function extractDocx(file: File): Promise<ExtractionResult> {
  const mammoth = await import("mammoth/mammoth.browser");
  const buffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  const text = result.value ?? "";
  const paragraphCount = text.split(/\n+/).filter((l: string) => l.trim()).length;
  return {
    text,
    pages: Math.max(1, Math.ceil(paragraphCount / 25)),
    extra: {},
    warning:
      result.messages?.length > 0
        ? `${result.messages.length} formatting note(s) from converter`
        : undefined,
  };
}

async function extractSpreadsheet(file: File): Promise<ExtractionResult> {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  const sheetTexts = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    return `--- Sheet: ${name} ---\n${csv}`;
  });

  return {
    text: sheetTexts.join("\n\n"),
    pages: workbook.SheetNames.length,
    extra: { Sheets: workbook.SheetNames.join(", ") },
  };
}

function formatGps(lat?: number, lon?: number): string | undefined {
  if (typeof lat !== "number" || typeof lon !== "number") return undefined;
  return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}

async function extractImage(file: File): Promise<ExtractionResult> {
  const extra: Record<string, string> = {};
  let warning: string | undefined;

  // Real EXIF / GPS metadata extraction (pure JS, no network dependency).
  try {
    const exifr = (await import("exifr")).default;
    const data = await exifr.parse(file, { gps: true, exif: true });
    if (data) {
      const gps = formatGps(data.latitude, data.longitude);
      if (gps) extra["GPS tag"] = gps;
      if (data.Make || data.Model) {
        extra["Camera"] = [data.Make, data.Model].filter(Boolean).join(" ");
      }
      if (data.DateTimeOriginal) {
        extra["Captured"] = new Date(data.DateTimeOriginal).toLocaleString();
      }
    }
  } catch {
    // No EXIF data present, or unsupported image type — not fatal.
  }

  // Real OCR via Tesseract.js. This downloads its language/worker assets
  // from a CDN on first use, so it degrades gracefully when offline.
  let text = "";
  try {
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");
    const { data } = await worker.recognize(file);
    text = data.text.trim();
    await worker.terminate();
    if (!text) warning = "OCR ran but found no legible text in this image.";
  } catch {
    warning =
      "OCR engine unavailable (likely offline) — indexed using file and EXIF metadata only.";
  }

  return { text, pages: 1, extra, warning };
}

export async function extractText(
  file: File,
  type: DocType
): Promise<ExtractionResult> {
  switch (type) {
    case "PDF":
      return extractPdf(file);
    case "Word":
      return extractDocx(file);
    case "Excel":
      return extractSpreadsheet(file);
    case "Image":
      return extractImage(file);
    default:
      return { text: "", pages: 1, extra: {} };
  }
}
