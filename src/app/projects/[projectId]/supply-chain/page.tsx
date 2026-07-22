"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, Truck, ShieldAlert, Plus } from "lucide-react";
import { seedKbDocuments, KbDocument } from "@/lib/ingestion-data";
import { getDocumentsByProject } from "@/lib/ingestion/db";
import { ScheduleActivity, ScheduleSettings, defaultScheduleSettings } from "@/lib/schedule-data";
import { calculateCpm, ScheduleCycleError } from "@/lib/schedule-engine";
import { ShipmentRecord, SupplierRecord, ShipmentStatus } from "@/lib/supply-chain-data";
import { CreateShipmentInput, CreateSupplierInput } from "@/lib/server/supply-chain-store";
import {
  assessShipmentRisk,
  assessSupplierRisk,
  summarizeSupplyChain,
} from "@/lib/supply-chain-engine";
import SupplyChainSummaryStrip from "@/components/supply-chain/supply-chain-summary";
import ShipmentTable from "@/components/supply-chain/shipment-table";
import ShipmentDetail from "@/components/supply-chain/shipment-detail";
import SupplierPanel from "@/components/supply-chain/supplier-panel";
import SupplierDependencyGraph from "@/components/supply-chain/supplier-dependency-graph";
import AddShipmentModal from "@/components/supply-chain/add-shipment-modal";
import AddSupplierModal from "@/components/supply-chain/add-supplier-modal";

type Tab = "shipments" | "suppliers";

export default function SupplyChainPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [tab, setTab] = useState<Tab>("shipments");
  const [supplierView, setSupplierView] = useState<"list" | "graph">("list");
  const [documents, setDocuments] = useState<KbDocument[]>([]);
  const [activities, setActivities] = useState<ScheduleActivity[]>([]);
  const [scheduleSettings, setScheduleSettings] = useState<ScheduleSettings>(defaultScheduleSettings);
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(null);
  const [showAddShipment, setShowAddShipment] = useState(false);
  const [showAddSupplier, setShowAddSupplier] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const docs = await getDocumentsByProject(projectId);
        if (!cancelled) setDocuments(docs.length > 0 ? docs : seedKbDocuments);
      } catch {
        if (!cancelled) setDocuments(seedKbDocuments);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  async function refreshShipments() {
    try {
      const res = await fetch(`/api/supply-chain/shipments?projectId=${projectId}`);
      const data = await res.json();
      if (Array.isArray(data.records)) setShipments(data.records);
    } catch {
      // Backend unreachable — shipment log stays empty rather than showing stale data.
    }
  }

  async function refreshSuppliers() {
    try {
      const res = await fetch(`/api/supply-chain/suppliers?projectId=${projectId}`);
      const data = await res.json();
      if (Array.isArray(data.records)) setSuppliers(data.records);
    } catch {
      // Backend unreachable — supplier registry stays empty rather than showing stale data.
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/supply-chain/shipments?projectId=${projectId}`);
        const data = await res.json();
        if (cancelled || !Array.isArray(data.records)) return;
        setShipments(data.records);
      } catch {
        // Backend unreachable — shipment log stays empty rather than showing stale data.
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
        const res = await fetch(`/api/supply-chain/suppliers?projectId=${projectId}`);
        const data = await res.json();
        if (cancelled || !Array.isArray(data.records)) return;
        setSuppliers(data.records);
      } catch {
        // Backend unreachable — supplier registry stays empty rather than showing stale data.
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
        const res = await fetch(`/api/schedule/activities?projectId=${projectId}`);
        const data = await res.json();
        if (cancelled || !Array.isArray(data.records)) return;
        setActivities(data.records);
      } catch {
        // Schedule module data is optional context here — fine if unavailable.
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
        const res = await fetch("/api/schedule/settings");
        const data = await res.json();
        if (!cancelled && data.settings) setScheduleSettings(data.settings);
      } catch {
        // Fall back to the client-side default.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const cpm = useMemo(() => {
    try {
      return calculateCpm(activities, scheduleSettings);
    } catch (err) {
      if (err instanceof ScheduleCycleError) return { activities: [], projectDurationDays: 0, projectFinishIso: "", projectFinish: "" };
      throw err;
    }
  }, [activities, scheduleSettings]);
  const supplierById = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);
  const activityById = useMemo(() => new Map(cpm.activities.map((a) => [a.id, a])), [cpm]);

  const shipmentRisks = useMemo(
    () =>
      shipments.map((s) =>
        assessShipmentRisk(
          s,
          s.supplierId ? supplierById.get(s.supplierId) ?? null : null,
          s.linkedActivityId ? activityById.get(s.linkedActivityId) ?? null : null
        )
      ),
    [shipments, supplierById, activityById]
  );
  const supplierRisks = useMemo(() => suppliers.map((s) => assessSupplierRisk(s)), [suppliers]);
  const summary = useMemo(() => summarizeSupplyChain(shipmentRisks, suppliers), [shipmentRisks, suppliers]);

  const selectedRisk = shipmentRisks.find((r) => r.shipment.id === selectedShipmentId) ?? null;
  const selectedSupplier = selectedRisk?.shipment.supplierId
    ? supplierById.get(selectedRisk.shipment.supplierId) ?? null
    : null;
  const selectedLinkedActivity = selectedRisk?.shipment.linkedActivityId
    ? activityById.get(selectedRisk.shipment.linkedActivityId) ?? null
    : null;

  async function handleCreateShipment(input: CreateShipmentInput) {
    try {
      const res = await fetch("/api/supply-chain/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, projectId }),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error);
      setShipments((prev) => [data.record, ...prev]);
      setShowAddShipment(false);
      setSelectedShipmentId(data.record.id);
    } catch {
      // Leave modal open on failure so the user's input isn't lost.
    }
  }

  async function handleCreateSupplier(input: CreateSupplierInput) {
    try {
      const res = await fetch("/api/supply-chain/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, projectId }),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error);
      setSuppliers((prev) => [data.record, ...prev]);
      setShowAddSupplier(false);
    } catch {
      // Leave modal open on failure so the user's input isn't lost.
    }
  }

  async function handleStatusChange(id: string, status: ShipmentStatus) {
    setShipments((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
    try {
      await fetch(`/api/supply-chain/shipments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
    } catch {
      refreshShipments();
    }
  }

  async function handleDeleteShipment(id: string) {
    setShipments((prev) => prev.filter((s) => s.id !== id));
    if (selectedShipmentId === id) setSelectedShipmentId(null);
    try {
      await fetch(`/api/supply-chain/shipments/${id}`, { method: "DELETE" });
    } catch {
      refreshShipments();
    }
  }

  async function handleDeleteSupplier(id: string) {
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    try {
      await fetch(`/api/supply-chain/suppliers/${id}`, { method: "DELETE" });
    } catch {
      refreshSuppliers();
    }
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-paper-border px-6 pt-5 pb-0 shrink-0">
        <Link
          href={`/projects/${projectId}`}
          className="inline-flex items-center gap-1 text-[12.5px] text-text-muted hover:text-text-primary transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          Project Overview
        </Link>
        <h1 className="mt-2 font-display font-semibold text-[19px] text-text-primary">
          Supply Chain Visibility &amp; Risk
        </h1>
        <p className="mt-0.5 text-[12.5px] text-text-muted max-w-2xl">
          Tracks critical equipment and shipments end to end, scores supplier and delivery risk,
          and flags anything that threatens a critical-path schedule activity.
        </p>

        <div className="mt-4 flex items-center justify-between gap-5">
          <div className="flex gap-5">
            <TabButton
              active={tab === "shipments"}
              onClick={() => setTab("shipments")}
              icon={<Truck className="h-[15px] w-[15px]" strokeWidth={1.75} />}
              label={`Shipments${shipments.length ? ` (${shipments.length})` : ""}`}
            />
            <TabButton
              active={tab === "suppliers"}
              onClick={() => setTab("suppliers")}
              icon={<ShieldAlert className="h-[15px] w-[15px]" strokeWidth={1.75} />}
              label={`Suppliers${suppliers.length ? ` (${suppliers.length})` : ""}`}
            />
          </div>
          <button
            onClick={() => (tab === "shipments" ? setShowAddShipment(true) : setShowAddSupplier(true))}
            className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3 py-1.5 text-[12.5px] font-medium hover:bg-ink/90 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            {tab === "shipments" ? "Add shipment" : "Add supplier"}
          </button>
        </div>
      </div>

      {tab === "shipments" && shipments.length > 0 && (
        <div className="px-6 pt-4">
          <SupplyChainSummaryStrip summary={summary} />
        </div>
      )}

      <div className="flex flex-1">
        {tab === "shipments" ? (
          shipments.length === 0 ? (
            <EmptyShipmentState onAdd={() => setShowAddShipment(true)} />
          ) : (
            <>
              <ShipmentTable risks={shipmentRisks} selectedId={selectedShipmentId} onSelect={setSelectedShipmentId} />
              <ShipmentDetail
                risk={selectedRisk}
                supplier={selectedSupplier}
                suppliers={suppliers}
                linkedActivity={selectedLinkedActivity}
                onStatusChange={handleStatusChange}
                onDelete={handleDeleteShipment}
              />
            </>
          )
        ) : (
          <div className="flex-1 flex flex-col">
            <div className="px-6 pt-3 flex gap-1.5 shrink-0">
              <button
                onClick={() => setSupplierView("list")}
                className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  supplierView === "list" ? "bg-ink text-white" : "text-text-muted hover:text-text-primary"
                }`}
              >
                List
              </button>
              <button
                onClick={() => setSupplierView("graph")}
                className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  supplierView === "graph" ? "bg-ink text-white" : "text-text-muted hover:text-text-primary"
                }`}
              >
                Dependency graph
              </button>
            </div>
            {supplierView === "list" ? (
              <SupplierPanel risks={supplierRisks} onDelete={handleDeleteSupplier} />
            ) : (
              <SupplierDependencyGraph suppliers={suppliers} />
            )}
          </div>
        )}
      </div>

      {showAddShipment && (
        <AddShipmentModal
          suppliers={suppliers}
          documents={documents}
          activities={activities}
          onClose={() => setShowAddShipment(false)}
          onCreate={handleCreateShipment}
        />
      )}
      {showAddSupplier && (
        <AddSupplierModal suppliers={suppliers} onClose={() => setShowAddSupplier(false)} onCreate={handleCreateSupplier} />
      )}
    </div>
  );
}

function EmptyShipmentState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
      <Truck className="h-7 w-7 text-text-muted mb-3" strokeWidth={1.5} />
      <p className="text-[14px] font-medium text-text-primary">No shipments tracked yet</p>
      <p className="mt-1.5 max-w-sm text-[12.5px] text-text-muted leading-relaxed">
        This is a real, empty tracker — add a critical shipment or piece of equipment to start
        scoring delivery risk against your schedule.
      </p>
      <button
        onClick={onAdd}
        className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-ink text-white px-3.5 py-2 text-[12.5px] font-medium hover:bg-ink/90 transition-colors"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
        Add first shipment
      </button>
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
      className={`flex items-center gap-1.5 pb-2.5 text-[13px] font-medium border-b-2 transition-colors ${
        active ? "border-ink text-text-primary" : "border-transparent text-text-muted hover:text-text-primary"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
