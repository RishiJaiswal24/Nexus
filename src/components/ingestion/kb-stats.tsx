import { KbDocument, DocType } from "@/lib/ingestion-data";
import { docTypeDotColor } from "@/lib/doc-type-style";
import { formatBytes } from "@/lib/ingestion/format";

const TYPES: DocType[] = ["PDF", "Excel", "Word", "Image"];

export default function KbStats({ documents }: { documents: KbDocument[] }) {
  const totalDocs = documents.length;
  const totalChunks = documents.reduce((sum, d) => sum + d.chunkCount, 0);
  const totalBytes = documents.reduce((sum, d) => sum + (d.sizeBytes || 0), 0);

  const breakdown = TYPES.map((type) => ({
    type,
    count: documents.filter((d) => d.type === type).length,
  })).filter((d) => d.count > 0);

  return (
    <div className="rounded-lg border border-ink-border bg-ink bg-grid overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <span className="font-mono text-[10.5px] uppercase tracking-widest text-text-inverse-muted">
          Unified knowledge base
        </span>
        <span className="font-mono text-[10.5px] uppercase tracking-widest text-signal-green flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-signal-green" />
          Indexing live
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-ink-border/70 border-t border-ink-border/70">
        <Stat value={totalDocs.toLocaleString()} label="documents indexed" />
        <Stat value={totalChunks.toLocaleString()} label="chunks created" />
        <Stat value={totalChunks.toLocaleString()} label="vector embeddings" />
        <Stat value={formatBytes(totalBytes)} label="raw storage" />
      </div>
      {breakdown.length > 0 && (
        <div className="flex flex-wrap gap-4 px-5 py-3 border-t border-ink-border/70">
          {breakdown.map((d) => (
            <div key={d.type} className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${docTypeDotColor[d.type]}`} />
              <span className="text-[11.5px] text-text-inverse-muted">
                {d.type} <span className="text-white font-mono">{d.count}</span>{" "}
                <span className="text-text-inverse-muted">
                  ({Math.round((d.count / totalDocs) * 100)}%)
                </span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="px-5 py-4">
      <div className="font-mono text-2xl text-white tabular-nums">{value}</div>
      <div className="mt-1 text-[11.5px] text-text-inverse-muted leading-snug">{label}</div>
    </div>
  );
}
