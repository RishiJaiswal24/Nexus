import { GridFSBucket, ObjectId } from "mongodb";
import { KbDocument } from "@/lib/ingestion-data";
import { getDb, toDoc, fromDoc, Doc } from "./mongodb";

const DOCUMENTS = "documents";
const BLOB_BUCKET = "docBlobs";

let initPromise: Promise<void> | null = null;
function init(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection(DOCUMENTS).createIndex({ projectId: 1, uploadedAtMs: -1 }),
        db.collection(DOCUMENTS).createIndex({ fileHash: 1 }, { sparse: true }),
      ]);
    })();
  }
  return initPromise;
}

async function getBucket(): Promise<GridFSBucket> {
  const db = await getDb();
  return new GridFSBucket(db, { bucketName: BLOB_BUCKET });
}

// ---------------------------------------------------------------------------
// Document metadata (replaces the IndexedDB "documents" object store)
// ---------------------------------------------------------------------------

export async function getAllDocuments(): Promise<KbDocument[]> {
  await init();
  const db = await getDb();
  const docs = await db.collection<Doc>(DOCUMENTS).find().sort({ uploadedAtMs: -1 }).toArray();
  return docs.map((d) => fromDoc<KbDocument>(d));
}

export async function getDocumentsByProject(projectId: string): Promise<KbDocument[]> {
  await init();
  const db = await getDb();
  const docs = await db
    .collection<Doc>(DOCUMENTS)
    .find({ projectId })
    .sort({ uploadedAtMs: -1 })
    .toArray();
  return docs.map((d) => fromDoc<KbDocument>(d));
}

export async function getDocument(id: string): Promise<KbDocument | null> {
  await init();
  const db = await getDb();
  const doc = await db.collection<Doc>(DOCUMENTS).findOne({ _id: id });
  return doc ? fromDoc<KbDocument>(doc) : null;
}

/** Upsert — same "put" semantics as the old idb `db.put(DOC_STORE, doc)`. */
export async function putDocument(doc: KbDocument): Promise<void> {
  await init();
  const db = await getDb();
  await db.collection<Doc>(DOCUMENTS).replaceOne({ _id: doc.id }, toDoc(doc) as Doc, { upsert: true });
}

export async function deleteDocument(id: string): Promise<void> {
  await init();
  const db = await getDb();
  await db.collection<Doc>(DOCUMENTS).deleteOne({ _id: id });
  await deleteBlob(id);
}

export async function findDuplicateDocument(hash: string): Promise<KbDocument | null> {
  await init();
  if (!hash) return null;
  const db = await getDb();
  const doc = await db.collection<Doc>(DOCUMENTS).findOne({ fileHash: hash });
  return doc ? fromDoc<KbDocument>(doc) : null;
}

export async function clearAll(): Promise<void> {
  await init();
  const db = await getDb();
  await db.collection<Doc>(DOCUMENTS).deleteMany({});
  const bucket = await getBucket();
  const files = await bucket.find().toArray();
  await Promise.all(files.map((f) => bucket.delete(f._id)));
}

/** No demo/seed documents exist (see seedKbDocuments in ingestion-data.ts) —
 * kept only so the seedIfEmpty call sites elsewhere in the app keep working. */
export async function seedIfEmpty(seed: KbDocument[]): Promise<KbDocument[]> {
  await init();
  const existing = await getAllDocuments();
  if (existing.length > 0 || seed.length === 0) return existing;
  const db = await getDb();
  await db.collection<Doc>(DOCUMENTS).insertMany(seed.map((d) => toDoc(d) as Doc));
  return seed;
}

// ---------------------------------------------------------------------------
// Original file blobs — GridFS (replaces the IndexedDB "blobs" object store)
// ---------------------------------------------------------------------------

export interface BlobPayload {
  buffer: Buffer;
  mimeType: string;
}

/** Idempotent "put" — deletes any prior GridFS file for this document id
 * before uploading, mirroring the old `db.put(BLOB_STORE, ...)` overwrite
 * semantics (a document's original file is 1:1 with its id). */
export async function putBlob(id: string, buffer: Buffer, mimeType: string): Promise<void> {
  await init();
  const bucket = await getBucket();
  await deleteBlob(id);
  await new Promise<void>((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(id, { metadata: { mimeType } });
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve());
    uploadStream.end(buffer);
  });
}

export async function getBlob(id: string): Promise<BlobPayload | null> {
  await init();
  const bucket = await getBucket();
  const files = await bucket.find({ filename: id }).sort({ uploadDate: -1 }).limit(1).toArray();
  const file = files[0];
  if (!file) return null;
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    const downloadStream = bucket.openDownloadStream(file._id as ObjectId);
    downloadStream.on("data", (chunk: Buffer) => chunks.push(chunk));
    downloadStream.on("error", reject);
    downloadStream.on("end", () => resolve());
  });
  const mimeType = (file.metadata as { mimeType?: string } | undefined)?.mimeType || "application/octet-stream";
  return { buffer: Buffer.concat(chunks), mimeType };
}

async function deleteBlob(id: string): Promise<void> {
  const bucket = await getBucket();
  const files = await bucket.find({ filename: id }).toArray();
  await Promise.all(files.map((f) => bucket.delete(f._id as ObjectId)));
}
