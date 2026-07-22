import { KbDocument } from "@/lib/ingestion-data";

/** The document (if any) that supersedes this one — i.e. some other doc in
 * the set names this one as its `supersedesDocId`. */
export function findSupersedingDoc(docs: KbDocument[], doc: KbDocument): KbDocument | null {
  return docs.find((d) => d.supersedesDocId === doc.id) ?? null;
}

/** True if a newer revision of this document exists in the set. */
export function isObsolete(docs: KbDocument[], doc: KbDocument): boolean {
  return findSupersedingDoc(docs, doc) !== null;
}

/** Follows supersession forward-links to the latest revision in a document's chain. Guards against cycles. */
export function latestRevision(docs: KbDocument[], doc: KbDocument): KbDocument {
  let current = doc;
  const seen = new Set([current.id]);
  for (;;) {
    const next = findSupersedingDoc(docs, current);
    if (!next || seen.has(next.id)) return current;
    seen.add(next.id);
    current = next;
  }
}

/** This document's own prior revisions, oldest first, walking supersedesDocId backward. Guards against cycles. */
export function revisionChain(docs: KbDocument[], doc: KbDocument): KbDocument[] {
  const byId = new Map(docs.map((d) => [d.id, d]));
  const chain: KbDocument[] = [];
  let current: KbDocument | undefined = doc;
  const seen = new Set<string>();
  while (current?.supersedesDocId && !seen.has(current.supersedesDocId)) {
    const prev = byId.get(current.supersedesDocId);
    if (!prev) break;
    chain.unshift(prev);
    seen.add(prev.id);
    current = prev;
  }
  return chain;
}
