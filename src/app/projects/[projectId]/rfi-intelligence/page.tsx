"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, MessagesSquare, ListChecks } from "lucide-react";
import {
  chatThread,
  precedentLibrary,
  ChatMessage,
  RfiRecord,
  SourceDoc,
} from "@/lib/rfi-data";
import { seedKbDocuments, KbDocument } from "@/lib/ingestion-data";
import { getDocumentsByProject } from "@/lib/ingestion/db";
import {
  findSimilarRfis,
  draftResponseFromPrecedent,
  draftRfiFromSource,
} from "@/lib/rfi-engine";
import { DeviationRecord } from "@/lib/compliance-data";
import { ScheduleActivity } from "@/lib/schedule-data";
import { ShipmentRecord, SupplierRecord } from "@/lib/supply-chain-data";
import type { EquipmentNode } from "@/lib/project-data";
import { findLinkedDeviations, findLinkedActivities, findLinkedShipments } from "@/lib/cross-link";
import ChatPanel from "@/components/rfi/chat-panel";
import SourcesPanel from "@/components/rfi/sources-panel";
import RfiLog from "@/components/rfi/rfi-log";
import RfiDetail, { RfiReferencePatch } from "@/components/rfi/rfi-detail";
import DraftModal from "@/components/rfi/draft-modal";
import EmptyState from "@/components/empty-state";

type Tab = "chat" | "log";
type Draft =
  | { kind: "response"; title: string; body: string }
  | {
      kind: "rfi";
      title: string;
      body: string;
      pending: {
        title: string;
        discipline: string;
        submittedBy: string;
        drawingDocId?: string;
        specDocId?: string;
        area?: string;
      };
    };

export default function RfiIntelligencePage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [tab, setTab] = useState<Tab>("chat");
  const [messages, setMessages] = useState<ChatMessage[]>(chatThread);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [rfiLog, setRfiLog] = useState<RfiRecord[]>([]);
  const [selectedRfiId, setSelectedRfiId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<KbDocument[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftBusy, setDraftBusy] = useState(false);
  const [deviations, setDeviations] = useState<DeviationRecord[]>([]);
  const [activities, setActivities] = useState<ScheduleActivity[]>([]);
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [equipmentNodes, setEquipmentNodes] = useState<EquipmentNode[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);

  // Read-only pulls from the other modules, just to power real "linked"
  // chips on the selected RFI — same discipline + shared wording, or (for
  // shipments/activities) an actual linkedActivityId/linkedDocId reference.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [devRes, actRes, shipRes, eqRes, supRes] = await Promise.all([
          fetch(`/api/compliance/deviations?projectId=${projectId}`).then((r) => r.json()),
          fetch(`/api/schedule/activities?projectId=${projectId}`).then((r) => r.json()),
          fetch(`/api/supply-chain/shipments?projectId=${projectId}`).then((r) => r.json()),
          fetch(`/api/projects/${projectId}/equipment`).then((r) => r.json()),
          fetch(`/api/supply-chain/suppliers?projectId=${projectId}`).then((r) => r.json()),
        ]);
        if (cancelled) return;
        if (Array.isArray(devRes.records)) setDeviations(devRes.records);
        if (Array.isArray(actRes.records)) setActivities(actRes.records);
        if (Array.isArray(shipRes.records)) setShipments(shipRes.records);
        if (Array.isArray(eqRes.records)) setEquipmentNodes(eqRes.records);
        if (Array.isArray(supRes.records)) setSuppliers(supRes.records);
      } catch {
        // Cross-module linking is a nice-to-have — leave it empty on failure.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const docs = await getDocumentsByProject(projectId);
        if (!cancelled) setDocuments(docs.length > 0 ? docs : seedKbDocuments);
      } catch {
        // documents API unreachable — fall back to the
        // static seed set so the module still answers questions.
        if (!cancelled) setDocuments(seedKbDocuments);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // RFI log is now persisted server-side (SQLite) instead of living only in
  // React state — the backend seeds it from the demo data on first run.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/rfi?projectId=${projectId}`);
        const data = await res.json();
        if (cancelled || !Array.isArray(data.records)) return;
        setRfiLog(data.records);
        setSelectedRfiId((prev) => prev ?? data.records[0]?.id ?? null);
      } catch {
        // Backend unreachable — leave the log empty rather than showing
        // stale static data as if it were persisted.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const lastAssistantMessage = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");
  const currentSources: SourceDoc[] = lastAssistantMessage?.sources ?? [];

  const selectedRecord = rfiLog.find((r) => r.id === selectedRfiId) ?? null;
  const similar = useMemo(
    () =>
      selectedRecord
        ? findSimilarRfis(selectedRecord, rfiLog, precedentLibrary)
        : [],
    [selectedRecord, rfiLog]
  );
  const linkedDeviations = useMemo(
    () => (selectedRecord ? findLinkedDeviations(selectedRecord, deviations) : []),
    [selectedRecord, deviations]
  );
  const linkedActivities = useMemo(
    () => (selectedRecord ? findLinkedActivities(selectedRecord, activities) : []),
    [selectedRecord, activities]
  );
  const linkedShipments = useMemo(
    () => (selectedRecord ? findLinkedShipments(selectedRecord, shipments) : []),
    [selectedRecord, shipments]
  );

  async function handleDraftRfi(source: SourceDoc) {
    if (draftBusy) return;
    const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
    const context = lastUserMsg?.text ?? "";
    // Local heuristic for title/discipline — cheap, deterministic, and
    // still used as the actual record fields on save.
    const inferred = draftRfiFromSource(source, context, rfiLog);

    setDraftBusy(true);
    let body: string;
    try {
      const res = await fetch("/api/rfi/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "new",
          sourceTitle: source.title,
          sourceDocType: source.docType,
          sourcePage: source.page,
          sourceSnippet: source.fullText ?? source.snippet,
          context,
        }),
      });
      const data = await res.json();
      if (!res.ok || typeof data.text !== "string") throw new Error(data?.error ?? `RFI draft request failed (${res.status})`);
      body = data.text;
    } catch (err) {
      // LLM unavailable — fall back to the deterministic template, but log
      // the real reason (Module 6 #23: this used to be a bare `catch {}`,
      // so the actual cause — missing key, bad model name, network error,
      // non-2xx from Gemini — never reached the console and couldn't be
      // diagnosed from the UI alone).
      console.error("RFI draft generation (new RFI) fell back to template:", err);
      body = [
        `${inferred.title}`,
        "",
        `Discipline: ${inferred.discipline}`,
        `Referencing: ${source.title} (${source.page})`,
        "",
        `"${source.snippet}"`,
        "",
        "Request: Please confirm intent and resolve the discrepancy noted above, or advise if a design deviation is being accepted.",
      ].join("\n");
    }
    setDraftBusy(false);

    setDraft({
      kind: "rfi",
      title: "Draft new RFI",
      body,
      pending: {
        title: inferred.title,
        discipline: inferred.discipline,
        submittedBy: "Draft — not yet submitted",
      },
    });
  }

  async function handleDraftResponse() {
    if (!selectedRecord || draftBusy) return;
    const top = similar[0];

    setDraftBusy(true);
    let body: string;
    try {
      const res = await fetch("/api/rfi/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "response",
          recordTitle: selectedRecord.title,
          recordDiscipline: selectedRecord.discipline,
          precedent: top
            ? {
                id: top.id,
                title: top.title,
                project: top.project,
                resolution: top.resolution,
                similarity: top.similarity,
              }
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok || typeof data.text !== "string") throw new Error(data?.error ?? `RFI draft request failed (${res.status})`);
      body = data.text;
    } catch (err) {
      console.error("RFI draft generation (response) fell back to precedent template:", err);
      body = draftResponseFromPrecedent(selectedRecord, similar);
    }
    setDraftBusy(false);

    setDraft({ kind: "response", title: "Draft response", body });
  }

  async function handleAddToLog() {
    if (!draft || draft.kind !== "rfi") return;
    try {
      const res = await fetch("/api/rfi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft.pending, projectId }),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error);
      setRfiLog((prev) => [data.record, ...prev]);
      setSelectedRfiId(data.record.id);
      setTab("log");
      setDraft(null);
    } catch {
      // Leave the modal open with an inline note rather than silently
      // dropping the draft the user just reviewed.
      setDraft((prev) =>
        prev && prev.kind === "rfi"
          ? { ...prev, body: `${prev.body}\n\n[Could not save to the RFI log — backend unreachable. Copy this draft manually.]` }
          : prev
      );
    }
  }

  async function handleUpdateReferences(id: string, patch: RfiReferencePatch) {
    setRfiLog((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    try {
      const res = await fetch(`/api/rfi/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.record) setRfiLog((prev) => prev.map((r) => (r.id === id ? data.record : r)));
    } catch {
      // Optimistic update stands even if the backend write fails.
    }
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-paper-border bg-paper-card px-6 pt-4">
        <Link
          href={`/projects/${projectId}`}
          className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-accent transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
          Project Overview
        </Link>

        <div className="mt-2 flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
              RFI
            </p>
            <h1 className="font-display font-semibold text-[20px] text-text-primary tracking-tight leading-snug">
              Project Knowledge &amp; RFI Intelligence Agent
            </h1>
          </div>
        </div>

        <div className="mt-4 flex gap-5">
          <TabButton
            active={tab === "chat"}
            onClick={() => setTab("chat")}
            icon={<MessagesSquare className="h-[15px] w-[15px]" strokeWidth={1.75} />}
            label="Ask"
          />
          <TabButton
            active={tab === "log"}
            onClick={() => setTab("log")}
            icon={<ListChecks className="h-[15px] w-[15px]" strokeWidth={1.75} />}
            label="RFI Log"
          />
        </div>
      </div>

      <div className="flex flex-1">
        {tab === "chat" ? (
          <>
            <ChatPanel
              messages={messages}
              setMessages={setMessages}
              documents={documents}
              activeSourceId={activeSourceId}
              setActiveSourceId={setActiveSourceId}
            />
            <SourcesPanel
              sources={currentSources}
              activeSourceId={activeSourceId}
              setActiveSourceId={setActiveSourceId}
              onDraftRfi={handleDraftRfi}
            />
          </>
        ) : rfiLog.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="No RFIs on file yet"
            description="This is a real, empty RFI log — draft one from a chat answer, or log one directly, and it will show up here with similar-RFI detection and a suggested resolution."
            action={{ label: "Ask the project a question", onClick: () => setTab("chat") }}
          />
        ) : (
          <>
            <RfiLog
              records={rfiLog}
              selectedId={selectedRfiId}
              onSelect={setSelectedRfiId}
            />
            <RfiDetail
              record={selectedRecord}
              similar={similar}
              projectId={projectId}
              documents={documents}
              equipmentNodes={equipmentNodes}
              suppliers={suppliers}
              onClose={() => setSelectedRfiId(null)}
              onDraftResponse={handleDraftResponse}
              onUpdateReferences={handleUpdateReferences}
              linkedDeviations={linkedDeviations}
              linkedActivities={linkedActivities}
              linkedShipments={linkedShipments}
            />
          </>
        )}
      </div>

      {draft && (
        <DraftModal
          title={draft.title}
          body={draft.body}
          onClose={() => setDraft(null)}
          onAddToLog={draft.kind === "rfi" ? handleAddToLog : undefined}
        />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 pb-3 text-[13px] border-b-2 transition-colors ${
        active
          ? "border-accent text-text-primary font-medium"
          : "border-transparent text-text-muted hover:text-text-primary"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
