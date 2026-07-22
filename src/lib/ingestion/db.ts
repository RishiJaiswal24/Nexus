import { KbDocument } from "@/lib/ingestion-data";

/**
 * This module used to wrap IndexedDB (browser-local storage). It now wraps
 * `/api/documents*`, a real server-side API backed by MongoDB — document
 * metadata in a `documents` collection, original file bytes in GridFS. No
 * knowledge-base data is stored in the browser anymore; every call here is
 * a network request. Function names/signatures are kept identical to the
 * old IndexedDB version so every caller (the ingestion pipeline, project
 * pages, dropzone/doc-detail components) needed zero changes.
 */

async function parseJsonOrThrow(res: Response, action: string) {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`${action} failed (${res.status}): ${body || res.statusText}`);
  }
  return res.json();
}

export async function getAllDocuments(): Promise<KbDocument[]> {
  const res = await fetch("/api/documents");
  const { records } = await parseJsonOrThrow(res, "Loading documents");
  return records as KbDocument[];
}

/** Every document now carries a projectId (see KbDocument) — this is the
 * query every project-scoped page should use instead of getAllDocuments(). */
export async function getDocumentsByProject(projectId: string): Promise<KbDocument[]> {
  const res = await fetch(`/api/documents?projectId=${encodeURIComponent(projectId)}`);
  const { records } = await parseJsonOrThrow(res, "Loading documents");
  return records as KbDocument[];
}

export async function getDocument(id: string): Promise<KbDocument | null> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  const { record } = await parseJsonOrThrow(res, "Loading document");
  return record as KbDocument;
}

export async function putDocument(doc: KbDocument): Promise<void> {
  const res = await fetch("/api/documents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(doc),
  });
  await parseJsonOrThrow(res, "Saving document");
}

export async function deleteDocument(id: string): Promise<void> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, { method: "DELETE" });
  await parseJsonOrThrow(res, "Deleting document");
}

export async function putBlob(id: string, blob: Blob): Promise<void> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}/blob`, {
    method: "POST",
    headers: { "Content-Type": blob.type || "application/octet-stream" },
    body: blob,
  });
  await parseJsonOrThrow(res, "Uploading file");
}

export async function getBlob(id: string): Promise<Blob | null> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}/blob`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Loading file failed (${res.status})`);
  return res.blob();
}

export async function clearAll(): Promise<void> {
  const res = await fetch("/api/documents", { method: "DELETE" });
  await parseJsonOrThrow(res, "Clearing documents");
}

/** No demo/seed documents exist today (seedKbDocuments is an empty array) —
 * kept so existing seedIfEmpty call sites keep working unchanged. */
export async function seedIfEmpty(seed: KbDocument[]): Promise<KbDocument[]> {
  const existing = await getAllDocuments();
  if (existing.length > 0) return existing;
  if (seed.length === 0) return existing;
  await Promise.all(seed.map((doc) => putDocument(doc)));
  return seed;
}

export async function findDuplicateDocument(hash: string): Promise<KbDocument | null> {
  if (!hash) return null;
  const res = await fetch(`/api/documents/duplicate?hash=${encodeURIComponent(hash)}`);
  const { record } = await parseJsonOrThrow(res, "Checking for duplicate document");
  return record as KbDocument | null;
}

export async function putDocumentWithHash(doc: KbDocument & { fileHash: string }): Promise<void> {
  await putDocument(doc);
}
