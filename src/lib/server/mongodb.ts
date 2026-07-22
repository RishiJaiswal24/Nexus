import { MongoClient, Db, Document } from "mongodb";

/**
 * Single shared MongoDB connection for every module store (projects,
 * compliance, schedule, supply-chain, RFI, commissioning). Replaces the
 * per-store `./data/nexus.db` SQLite file — all six stores now open
 * collections in the same database via `getDb()`.
 *
 * Set MONGODB_URI (and optionally MONGODB_DB) in `.env.local`. See
 * `.env.example`.
 */

const dbName = process.env.MONGODB_DB || "nexus";

declare global {
  // eslint-disable-next-line no-var
  var _nexusMongoClientPromise: Promise<MongoClient> | undefined;
}

function createClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      "Missing MONGODB_URI environment variable. Copy .env.example to .env.local and set it " +
        "(e.g. mongodb://localhost:27017 or a MongoDB Atlas connection string)."
    );
  }
  const client = new MongoClient(uri);
  return client.connect();
}

// Lazy on purpose: nothing connects (or throws over a missing
// MONGODB_URI) just because this module was imported — e.g. during
// `next build`'s route analysis, before `.env.local` is necessarily
// loaded. The connection is only opened the first time a store actually
// calls getDb().
//
// In dev, Next.js hot-reloads route modules, which would otherwise open a
// fresh MongoClient (and a fresh connection pool) on every edit. Caching
// the connect() promise on `global` survives module reloads. In
// production there's one module instance per server process, so a
// module-scoped variable is enough.
let clientPromise: Promise<MongoClient> | undefined;

function getClientPromise(): Promise<MongoClient> {
  if (process.env.NODE_ENV === "development") {
    if (!global._nexusMongoClientPromise) {
      global._nexusMongoClientPromise = createClientPromise();
    }
    return global._nexusMongoClientPromise;
  }
  if (!clientPromise) {
    clientPromise = createClientPromise();
  }
  return clientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db(dbName);
}

// --- id <-> _id mapping ----------------------------------------------------
// Every domain record already carries its own human-readable string id
// (proj-xxxxx, RFI-0001, NCR-0001, ...). Rather than adding a redundant
// ObjectId, that id is stored directly as Mongo's `_id`, which also gets it
// free uniqueness + a primary-key index. `Doc` is the generic collection
// type every store uses so `_id` is typed as `string` instead of the
// driver's default `ObjectId`.
export type Doc = Document & { _id: string };

export function toDoc<T extends { id: string }>(record: T): Document {
  const { id, ...rest } = record;
  return { _id: id, ...rest };
}

export function fromDoc<T>(doc: Document): T {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest } as T;
}

// --- Auto-incrementing human-readable sequences (RFI-0001, NCR-0001, ...) --
// Mirrors the old `*_sequence` SQLite tables: a single counters collection,
// one document per counter, `seq` holds the *next* value to hand out.

interface CounterDoc extends Document {
  _id: string;
  seq: number;
}

/**
 * Atomically returns the next value for `counterId` (creating it at
 * `initial` on first use) and advances the counter by `step`. Mirrors the
 * old pattern of `INSERT OR IGNORE ... ; SELECT next_number ; UPDATE ...
 * SET next_number = next_number + step`.
 */
export async function nextSequenceValue(counterId: string, initial: number, step = 1): Promise<number> {
  const db = await getDb();
  const counters = db.collection<CounterDoc>("counters");
  // Only takes effect the first time this counter is used.
  await counters.updateOne({ _id: counterId }, { $setOnInsert: { seq: initial } }, { upsert: true });
  const before = await counters.findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: step } },
    { returnDocument: "before" }
  );
  return before!.seq;
}

/** Force a counter to a specific next value (used by seedIfEmpty paths that
 * derive the starting number from pre-existing seed ids). */
export async function setSequenceValue(counterId: string, next: number): Promise<void> {
  const db = await getDb();
  await db.collection<CounterDoc>("counters").updateOne({ _id: counterId }, { $set: { seq: next } }, { upsert: true });
}
