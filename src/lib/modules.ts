import {
  FileStack,
  ShieldCheck,
  GaugeCircle,
  Ship,
  ClipboardCheck,
  MessagesSquare,
  Search,
  Bot,
  LucideIcon,
} from "lucide-react";

export type ModuleStatus = "active" | "planned";

export interface ModuleCapability {
  label: string;
}

export interface ModuleDef {
  id: number;
  slug: string;
  name: string;
  shortName: string;
  icon: LucideIcon;
  tagline: string;
  description: string;
  status: ModuleStatus;
  metricLabel: string;
  metricValue: string;
  metricTrend: "up" | "down" | "flat";
  capabilities: string[];
}

export const modules: ModuleDef[] = [
  {
    id: 1,
    slug: "ingestion",
    name: "Document Intelligence & Data Ingestion",
    shortName: "Ingestion",
    icon: FileStack,
    tagline: "Every document, one indexed knowledge base",
    description:
      "Pulls in PDFs, spreadsheets, drawings, and photos from every corner of the project and turns them into searchable, structured knowledge.",
    status: "active",
    metricLabel: "documents indexed",
    metricValue: "0",
    metricTrend: "flat",
    capabilities: [
      "PDF / Excel / DOCX / image upload",
      "OCR + text extraction",
      "Document classification",
      "Smart chunking",
      "Metadata extraction",
      "Vector embeddings",
      "Unified project knowledge base",
    ],
  },
  {
    id: 2,
    slug: "compliance",
    name: "Specification & Quality Compliance Agent",
    shortName: "Compliance",
    icon: ShieldCheck,
    tagline: "Catch deviations before they become non-conformances",
    description:
      "Reads specifications against POs, vendor submittals, and shop drawings, flags deviations, and scores every deliverable for compliance risk.",
    status: "active",
    metricLabel: "open deviations",
    metricValue: "0",
    metricTrend: "flat",
    capabilities: [
      "Extract technical requirements",
      "Compare specification vs PO",
      "Compare specification vs vendor submittal",
      "Shop drawing compliance check",
      "Deviation detection",
      "Non-conformance flagging",
      "Compliance score",
      "Severity / risk classification",
      "Quality audit trail",
      "AI compliance report generation",
    ],
  },
  {
    id: 3,
    slug: "schedule-risk",
    name: "Predictive Schedule Risk Engine",
    shortName: "Schedule Risk",
    icon: GaugeCircle,
    tagline: "See the delay before it hits the critical path",
    description:
      "Ingests the Gantt, models dependency and lead-time risk, and forecasts where the schedule is most likely to slip.",
    status: "active",
    metricLabel: "at-risk activities",
    metricValue: "0",
    metricTrend: "flat",
    capabilities: [
      "Schedule / Gantt data ingestion",
      "Critical path analysis",
      "Procurement delay tracking",
      "Equipment lead-time analysis",
      "Workforce availability analysis",
      "Weather impact analysis (live forecast + seasonal heuristic)",
      "Delay risk prediction",
      "Activity dependency risk",
      "Risk heatmap",
      "AI-generated mitigation plans",
      "\u201cWhat-if\u201d schedule simulation",
    ],
  },
  {
    id: 4,
    slug: "supply-chain",
    name: "Supply Chain Visibility & Risk Agent",
    shortName: "Supply Chain",
    icon: Ship,
    tagline: "Know where every critical asset is, always",
    description:
      "Tracks critical equipment and shipments end to end, scores supplier risk, and surfaces alternatives before a delay becomes a crisis.",
    status: "active",
    metricLabel: "shipments tracked",
    metricValue: "0",
    metricTrend: "flat",
    capabilities: [
      "Critical equipment tracking",
      "Shipment status dashboard",
      "Supplier risk scoring",
      "Delivery delay prediction",
      "Geospatial shipment map",
      "Multi-tier supplier tracking",
      "Critical-path delivery alerts",
      "Alternative supplier recommendation",
      "Procurement alternative modelling",
      "Equipment ETA risk analysis",
    ],
  },
  {
    id: 5,
    slug: "commissioning",
    name: "Commissioning QA Copilot",
    shortName: "Commissioning",
    icon: ClipboardCheck,
    tagline: "Guided testing, standard by standard",
    description:
      "Walks the field team through Integrated System Testing against TIA-942 / BICSI / Tier standards, and builds the as-commissioned record as you go.",
    status: "active",
    metricLabel: "tests completed",
    metricValue: "0",
    metricTrend: "flat",
    capabilities: [
      "Commissioning checklist generation",
      "TIA-942 / BICSI / Tier standard knowledge base",
      "Step-by-step test guidance",
      "Integrated System Testing workflow",
      "Acceptance criteria validation",
      "Test result capture",
      "Automatic test record generation",
      "Non-conformance detection",
      "Retest tracking",
      "Commissioning progress dashboard",
      "As-commissioned documentation generation",
    ],
  },
  {
    id: 6,
    slug: "rfi-intelligence",
    name: "Project Knowledge & RFI Intelligence Agent",
    shortName: "RFI Intelligence",
    icon: MessagesSquare,
    tagline: "Ask the project anything, with sources",
    description:
      "A RAG chatbot over every project document that answers technical and contractual questions, surfaces similar RFIs, and drafts new ones.",
    status: "active",
    metricLabel: "open RFIs",
    metricValue: "0",
    metricTrend: "flat",
    capabilities: [
      "RAG chatbot over all project documents",
      "Technical Q&A",
      "Contractual Q&A",
      "Source citations with page / document",
      "RFI search",
      "Similar RFI detection",
      "Previous resolution recommendation",
      "Change-order impact analysis",
      "Meeting-minutes search",
      "Cross-document conflict detection",
      "Automatic RFI draft generation",
    ],
  },
  {
    id: 7,
    slug: "knowledge",
    name: "Knowledge Base",
    shortName: "Knowledge Base",
    icon: Search,
    tagline: "Search every project document at once",
    description:
      "A single search over every document in the project — specs, drawings, submittals, POs, inspection reports — ranked by relevance instead of buried in folders.",
    status: "active",
    metricLabel: "documents indexed",
    metricValue: "0",
    metricTrend: "flat",
    capabilities: [
      "Full-text + semantic search across all document types",
      "Ranked results by relevance",
      "Filter by document type, discipline, or revision",
      "Jump straight to the matching passage",
    ],
  },
  {
    id: 8,
    slug: "copilot",
    name: "AI Copilot",
    shortName: "AI Copilot",
    icon: Bot,
    tagline: "Ask across every module at once",
    description:
      "A project-wide assistant that reasons across Compliance, Schedule, Supply Chain, Commissioning, and RFIs together — not one module's AI at a time.",
    status: "active",
    metricLabel: "modules reachable",
    metricValue: "6",
    metricTrend: "flat",
    capabilities: [
      "Cross-module question routing",
      "Grounded, cited answers",
      "Connects records across domains (e.g. shipment -> schedule risk)",
      "Always scoped to the active project",
    ],
  },
];

export const getModule = (slug: string) => modules.find((m) => m.slug === slug);
