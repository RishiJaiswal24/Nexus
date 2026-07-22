This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Seed / demo data

Operational project records start genuinely empty. There are no seeded
documents, schedule activities, shipments, suppliers, RFIs, or NCRs
anywhere in the app — what you see there is only ever what you (or the
AI, when you ask it to scan/analyze) actually add. The one exception is
Module 5: the commissioning checklist auto-seeds a standards-derived
baseline (see `commissioning-data.ts`), described in the code itself as
a "minimum-viable hardcoded checklist" covering TIA-942-B / BICSI-002
Integrated Systems Testing scope — deterministic checklist + status
data, not AI-generated. Every write (including status updates against
that checklist, and document uploads in Module 1) goes through a real
API route backed by MongoDB, so it survives restarts.

## Modules

1. **Document Intelligence & Data Ingestion** — real upload/parse/chunk/embed pipeline. Extraction/classification/chunking/embedding run client-side, but persistence is server-side: document metadata + chunks in MongoDB (`documents` collection), original file bytes in MongoDB GridFS via `/api/documents*` — nothing is stored in the browser.
2. **Specification & Quality Compliance Agent** — live compliance scan over your uploaded documents; requirement extraction is regex/rule-based and target matching uses token/vector similarity, so it can mismatch the wrong requirement to the wrong passage. Every result carries a confidence score, and low-confidence matches are surfaced as **Needs Review** rather than auto-passed/failed — call this out in the demo, it's a credibility feature, not a limitation to hide. NCR log persisted in MongoDB.
3. **Predictive Schedule Risk Engine** — add your own schedule activities (with predecessors) through the UI or `/api/schedule/activities`. This is an AI-assisted predictive risk engine built on real CPM/float calculation and multi-factor rule-based risk scoring (procurement status, workforce, weather) — not a trained ML model. Risk log persisted in MongoDB.
4. **Supply Chain Visibility & Risk Agent** — add real suppliers and tracked shipments through the UI or `/api/supply-chain/*`; scores supplier and shipment risk, cross-checks against critical-path schedule activities, and generates AI alternative-sourcing recommendations. Shipment tracking uses a carrier-connector architecture (see `tracking-providers.ts`): DHL and FedEx providers are explicit stubs (`isLive: false`), so the prototype currently demonstrates manual tracking data with carrier-integration readiness, not live shipment tracking. Persisted in MongoDB.
5. **Commissioning QA Copilot** — implemented, but currently a structured checklist workflow rather than an AI copilot: a standards-derived Integrated Systems Testing checklist (TIA-942-B, BICSI-002) with Pass/Fail/Retest status, notes, and a summary/documentation package. There is no AI guidance through test sequences or AI-based acceptance-criteria analysis yet — that's the main gap versus the "AI copilot" framing.
6. **Project Knowledge & RFI Intelligence Agent** — RAG-style chat over your uploaded documents: the browser retrieves candidate source chunks (vector/hybrid search) and sends them to `/api/chat`, where Gemini answers grounded only in those supplied sources, with citations. It's genuinely grounded, but retrieval is browser-driven rather than a fully server-side, centralized RAG architecture. RFI log persisted in MongoDB.

## AI features (embeddings, grounded answers, RFI drafting)

Module 1 ingestion (real embeddings) and Module 6 (vector search, grounded
chat, RFI drafting) call the Gemini API from server-only Route Handlers.
Copy `.env.example` to `.env.local` and set:

```
GEMINI_API_KEY=your-key-here
```

Get a key at https://aistudio.google.com/apikey. Without a key, the app
still runs — uploads are parsed/chunked/stored in full and every log is
persisted normally, but new chunks won't have embeddings and AI-generated
narratives (chat, RFI drafting, mitigation plans, alternative-sourcing
recommendations) fall back to deterministic templates, with an inline note
explaining why.

Everything server-side (projects, RFI log, NCR log, schedule
activities/risk log, supply-chain shipments/suppliers, commissioning
checklist) is persisted in MongoDB via `src/lib/server/mongodb.ts`
(shared connection) and the six `*-store.ts` modules. Set `MONGODB_URI`
in `.env.local` — see `.env.example` — pointing at a local `mongod`
(`mongodb://localhost:27017`) or a MongoDB Atlas cluster
(`mongodb+srv://...`); the database name defaults to `nexus`
(override with `MONGODB_DB`). That's a real, durable, shared write
path — every collection is keyed by `projectId`, so it's ready for a
real multi-user/multi-project backend, not just a single local file. The
document knowledge base (Module 1) is stored the same way — document
metadata/chunks in MongoDB, original files in MongoDB GridFS — so all
six modules now share one server-side database and nothing is
browser-local.

## Getting Started

First, set up MongoDB and your environment:

```bash
cp .env.example .env.local
# then edit .env.local and set MONGODB_URI, e.g.:
#   MONGODB_URI=mongodb://localhost:27017   (local mongod)
#   MONGODB_URI=mongodb+srv://<user>:<pw>@<cluster>.mongodb.net   (Atlas)
```

No manual schema setup is needed — collections and indexes are created
automatically the first time each store is used.

Then run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
