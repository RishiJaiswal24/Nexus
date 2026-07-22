"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ContractType } from "@/lib/project-data";

const contractTypes: ContractType[] = ["EPC", "EPCM", "Design-Build", "Design-Bid-Build"];

export default function NewProjectPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [client, setClient] = useState("");
  const [location, setLocation] = useState("");
  const [contractType, setContractType] = useState<ContractType>("EPC");
  const [startDateIso, setStartDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [targetCompletionIso, setTargetCompletionIso] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !code.trim() || !client.trim()) {
      setError("Name, code, and client are required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          code,
          client,
          location,
          contractType,
          status: "Planning",
          startDateIso,
          targetCompletionIso: targetCompletionIso || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.record) throw new Error(data?.error ?? "Failed to create project");
      router.push(`/projects/${data.record.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
      setSubmitting(false);
    }
  }

  return (
    <div className="p-6 max-w-xl">
      <Link
        href="/projects"
        className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-accent transition-colors"
      >
        <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
        Projects
      </Link>

      <h1 className="mt-2 font-display font-semibold text-[20px] text-text-primary tracking-tight">
        New Project
      </h1>
      <p className="mt-1 text-[13px] text-text-muted">
        Every document, compliance check, schedule, shipment, and RFI you create afterward will live inside this
        project.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <Field label="Project name" required>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Meridian Data Center Campus"
            className={inputCls}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Project code" required>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="MDC-01" className={inputCls} />
          </Field>
          <Field label="Contract type">
            <select value={contractType} onChange={(e) => setContractType(e.target.value as ContractType)} className={inputCls}>
              {contractTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Client" required>
          <input value={client} onChange={(e) => setClient(e.target.value)} placeholder="e.g. Meridian Digital Infrastructure" className={inputCls} />
        </Field>

        <Field label="Location">
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Ashburn, VA" className={inputCls} />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Start date">
            <input type="date" value={startDateIso} onChange={(e) => setStartDateIso(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Target completion">
            <input type="date" value={targetCompletionIso} onChange={(e) => setTargetCompletionIso(e.target.value)} className={inputCls} />
          </Field>
        </div>

        {error && <p className="text-[12.5px] text-signal-red">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-accent px-4 py-2 text-[13px] font-medium text-white hover:bg-accent/90 transition-colors disabled:opacity-60"
        >
          {submitting ? "Creating…" : "Create Project"}
        </button>
      </form>
    </div>
  );
}

const inputCls =
  "w-full rounded-md border border-paper-border bg-paper px-3 py-2 text-[13px] focus:bg-white focus:border-accent/50 outline-none transition-colors";

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block mb-1.5 text-[12.5px] font-medium text-text-primary">
        {label}
        {required && <span className="text-signal-red"> *</span>}
      </span>
      {children}
    </label>
  );
}
