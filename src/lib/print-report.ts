/**
 * Lightweight "export to PDF" for compliance reports.
 *
 * Rather than pulling in a PDF-generation library, this renders a clean,
 * print-stylesheet-only HTML document in a new tab and triggers the
 * browser's print dialog, where "Save as PDF" produces a real, presentable
 * PDF. This keeps the report's layout (headings, tables, spacing) fully
 * under our control without a new dependency.
 */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const BASE_STYLES = `
  @page { margin: 20mm; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    color: #14161a;
    line-height: 1.5;
    max-width: 780px;
    margin: 0 auto;
    padding: 32px 24px;
  }
  .letterhead {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 2px solid #14161a;
    padding-bottom: 14px;
    margin-bottom: 20px;
  }
  .letterhead h1 { font-size: 18px; margin: 0 0 2px; }
  .letterhead .sub { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; }
  .letterhead .meta { text-align: right; font-size: 11px; color: #6b7280; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #6b7280; margin: 22px 0 6px; }
  .card { border: 1px solid #e2e4e8; border-radius: 8px; padding: 12px 14px; margin-bottom: 8px; background: #fafafa; }
  .card p { margin: 0; font-size: 13px; }
  .card .cap { font-size: 11px; color: #6b7280; margin-top: 6px; }
  .pill { display: inline-block; border-radius: 999px; padding: 2px 8px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; margin-right: 6px; }
  .pill.critical { background: #fde2e1; color: #b3261e; }
  .pill.major { background: #fdf0d5; color: #9a6700; }
  .pill.minor { background: #e3edff; color: #2851c4; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 6px; }
  th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid #e2e4e8; }
  th { text-transform: uppercase; font-size: 10.5px; color: #6b7280; letter-spacing: 0.04em; }
  .saved {
    margin-top: 24px;
    border-top: 1px dashed #c8cbd1;
    padding-top: 12px;
    font-size: 11.5px;
    color: #6b7280;
  }
  .saved b { color: #14161a; }
  .footer { margin-top: 28px; font-size: 10.5px; color: #9aa0a8; }
  @media print {
    .no-print { display: none; }
  }
`;

export function openPrintableReport(title: string, bodyHtml: string) {
  const win = window.open("", "_blank", "noopener,noreferrer");
  if (!win) return;
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(
      title
    )}</title><style>${BASE_STYLES}</style></head><body>${bodyHtml}<script>window.onload = () => setTimeout(() => window.print(), 250);<\/script></body></html>`
  );
  win.document.close();
  win.focus();
}

export { escapeHtml };
