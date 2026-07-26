# Nexus – AI-Powered Data Center Construction Intelligence Platform

Nexus is an AI-powered construction intelligence platform designed for enterprise data center projects. It centralizes project documentation, quality compliance, schedule risk, supply chain visibility, commissioning, and project knowledge into a unified workspace.

The platform combines deterministic engineering workflows with AI-assisted analysis to improve transparency, traceability, and decision-making throughout the project lifecycle.

---

# Key Features

## 1. Document Intelligence & Data Ingestion

- Upload engineering documents, specifications, drawings, and reports.
- Automatic document parsing, classification, chunking, and embedding.
- Original files stored securely in MongoDB GridFS.
- Document metadata and semantic chunks stored in MongoDB.
- Persistent knowledge base shared across all modules.

---

## 2. Specification & Quality Compliance Agent

Analyzes uploaded documents against project specifications.

Features include:

- Requirement extraction
- Similarity-based compliance matching
- Confidence scoring
- Needs Review detection for uncertain matches
- NCR (Non-Conformance Report) generation

Compliance results are persisted in MongoDB.

---

## 3. Predictive Schedule Risk Engine

AI-assisted schedule monitoring built on deterministic project scheduling.

Capabilities include:

- CPM calculation
- Float analysis
- Dependency tracking
- Procurement risk evaluation
- Workforce risk evaluation
- Weather impact assessment
- Multi-factor schedule risk scoring

Activities and risk logs are permanently stored in MongoDB.

---

## 4. Supply Chain Visibility & Risk Agent

Track suppliers and project shipments while evaluating supply chain risk.

Features include:

- Supplier management
- Shipment tracking
- Critical-path dependency analysis
- AI-generated alternative sourcing recommendations
- Risk scoring

Current shipment providers (DHL/FedEx) are implemented as integration-ready connectors using manual tracking data.

All supply-chain data is stored in MongoDB.

---

## 5. Commissioning QA Copilot

Provides a structured commissioning workflow based on industry standards.

Includes:

- Integrated Systems Testing checklist
- Pass / Fail / Retest workflow
- Testing notes
- Documentation package generation
- Progress summaries

The checklist is initialized from TIA-942-B and BICSI-002 baseline requirements.

---

## 6. Project Knowledge & RFI Intelligence Agent

Provides grounded AI assistance using project documentation.

Features include:

- Semantic document search
- RAG-based question answering
- Citation-backed responses
- AI-assisted RFI drafting
- Persistent RFI log

Gemini generates responses only from retrieved project documents to minimize hallucinations.

---

# Data Persistence

Unlike prototype applications that rely on browser storage, Nexus uses a centralized MongoDB backend.

Persisted data includes:

- Documents
- Document embeddings
- Project metadata
- Schedule activities
- Schedule risks
- Suppliers
- Shipments
- NCR logs
- RFI logs
- Commissioning checklist progress

All records are organized by **Project ID**, allowing multiple projects to coexist within the same database.

---

# AI Architecture

Nexus combines deterministic engineering workflows with modern AI capabilities.

AI features include:

- Document embeddings
- Semantic search
- Grounded question answering
- AI-assisted RFI drafting
- Compliance narrative generation
- Alternative sourcing recommendations
- Schedule mitigation recommendations

When AI services are unavailable, the application automatically falls back to deterministic workflows while preserving full functionality.

---

# Technology Stack

### Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS

### Backend

- Next.js Route Handlers
- MongoDB
- MongoDB GridFS

### AI

- Google Gemini API
- Semantic Embeddings
- Vector Search
- Retrieval-Augmented Generation (RAG)

---

# Project Architecture

The platform consists of six integrated modules sharing a centralized backend.

```
Document Upload
        │
        ▼
Document Processing
        │
        ▼
MongoDB + GridFS
        │
 ┌──────┼──────────┐
 │      │          │
 ▼      ▼          ▼
Compliance   Schedule   Supply Chain
     │          │            │
     └──────┬───┘            │
            ▼                │
      Knowledge Base         │
            │                │
            ▼                ▼
      Gemini AI Services
            │
            ▼
Grounded Insights & Recommendations
```

---

# Environment Variables

The project requires the following environment variables.

```env
MONGODB_URI=
MONGODB_DB=
GEMINI_API_KEY=
```

---

# Installation

Install dependencies.

```bash
npm install
```

Configure environment variables.

```bash
cp .env.example .env.local
```

Update `.env.local` with your MongoDB connection string and Gemini API key.

Start the application.

```bash
npm run dev
```

---

# Project Highlights

- AI-powered construction intelligence platform
- Centralized document knowledge base
- Persistent MongoDB storage
- Retrieval-Augmented Generation (RAG)
- Semantic document search
- Engineering compliance analysis
- Predictive schedule risk assessment
- Supply chain visibility
- Commissioning management
- Grounded AI responses with citations

---

# Future Enhancements

- Live ERP integration
- Real-time shipment tracking
- AI-assisted commissioning guidance
- Multi-user authentication
- Role-based access control
- Enterprise dashboard analytics
- Cloud deployment
- Digital twin integration
