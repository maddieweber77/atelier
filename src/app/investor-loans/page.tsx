"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { AdminOnly } from "@/components/auth/AdminOnly";
import { formatCurrency, formatDate } from "@/lib/utils";

type LedgerEntry = {
  id: string;
  type: "LOAN" | "REPAYMENT";
  amountUsd: number;
  entryDate: string;
  createdAt: string;
};

type LedgerData = {
  entries: LedgerEntry[];
  summary: {
    totalLoaned: number;
    totalRepaid: number;
    balance: number;
  };
};

export default function FamilyLedgerPage() {
  const [data, setData] = useState<LedgerData | null>(null);
  const [showForm, setShowForm] = useState(false);

  async function load() {
    const r = await fetch("/api/investor-loans");
    if (r.ok) setData(await r.json());
  }

  useEffect(() => {
    load();
  }, []);

  if (!data) return <p className="text-neutral-400">Loading...</p>;

  const loans = data.entries.filter((e) => e.type === "LOAN");
  const repayments = data.entries.filter((e) => e.type === "REPAYMENT");

  return (
    <div className="max-w-3xl">
      <div className="flex items-center justify-between mb-6 sm:mb-8 flex-wrap gap-3">
        <h1 className="text-2xl sm:text-3xl">Debts</h1>
        <AdminOnly>
          <Button onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : "+ Add Entry"}
          </Button>
        </AdminOnly>
      </div>

      {/* KPI: total owed */}
      <div className="bg-white border border-periwinkle/30 rounded-sm p-6 sm:p-8 mb-8">
        <p className="text-xs uppercase tracking-widest text-blue/70 mb-2">
          Total owed to Mom &amp; Dad
        </p>
        <p className="text-4xl sm:text-5xl font-serif text-navy mb-3">
          {formatCurrency(data.summary.balance)}
        </p>
        <div className="text-xs text-neutral-500 space-x-3">
          <span>
            <span className="font-mono">
              {formatCurrency(data.summary.totalLoaned)}
            </span>{" "}
            loaned
          </span>
          <span className="text-neutral-300">·</span>
          <span>
            <span className="font-mono">
              {formatCurrency(data.summary.totalRepaid)}
            </span>{" "}
            repaid
          </span>
        </div>
      </div>

      {/* Add entry form (admin only) */}
      <AdminOnly>
        {showForm && <AddEntryForm onSaved={() => { setShowForm(false); load(); }} />}
      </AdminOnly>

      {/* Loans */}
      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-widest text-neutral-400 mb-3">
          Loans ({loans.length})
        </h2>
        {loans.length === 0 ? (
          <p className="text-sm text-neutral-400">No loans recorded yet.</p>
        ) : (
          <div className="bg-white border border-neutral-200 rounded-sm divide-y divide-neutral-100">
            {loans.map((e) => (
              <EntryRow key={e.id} entry={e} onChange={load} />
            ))}
          </div>
        )}
      </section>

      {/* Repayments */}
      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-widest text-neutral-400 mb-3">
          Repayments ({repayments.length})
        </h2>
        {repayments.length === 0 ? (
          <p className="text-sm text-neutral-400">
            None yet — when repayments start, they&apos;ll show up here.
          </p>
        ) : (
          <div className="bg-white border border-neutral-200 rounded-sm divide-y divide-neutral-100">
            {repayments.map((e) => (
              <EntryRow key={e.id} entry={e} onChange={load} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function EntryRow({
  entry,
  onChange,
}: {
  entry: LedgerEntry;
  onChange: () => void;
}) {
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!confirm("Delete this entry?")) return;
    setDeleting(true);
    const r = await fetch(`/api/investor-loans/${entry.id}`, { method: "DELETE" });
    if (r.ok) onChange();
    setDeleting(false);
  }

  return (
    <div className="flex items-center justify-between px-4 py-3 gap-3">
      <span className="text-sm text-neutral-600 whitespace-nowrap">
        {formatDate(entry.entryDate)}
      </span>
      <span className="font-mono text-sm text-navy flex-1 text-right">
        {formatCurrency(entry.amountUsd)}
      </span>
      <AdminOnly>
        <button
          onClick={handleDelete}
          disabled={deleting}
          className="text-xs text-neutral-400 hover:text-status-error transition-colors px-2"
          aria-label="Delete entry"
        >
          {deleting ? "..." : "×"}
        </button>
      </AdminOnly>
    </div>
  );
}

function AddEntryForm({ onSaved }: { onSaved: () => void }) {
  const [type, setType] = useState<"LOAN" | "REPAYMENT">("LOAN");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setError("Amount must be a positive number");
      return;
    }
    setSaving(true);
    const r = await fetch("/api/investor-loans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        amountUsd: amountNum,
        entryDate: new Date(date).toISOString(),
      }),
    });
    setSaving(false);
    if (r.ok) {
      onSaved();
    } else {
      const data = await r.json().catch(() => ({}));
      setError(data.error || "Failed to save entry");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-neutral-200 rounded-sm p-5 mb-8"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
        <Select
          label="Type"
          value={type}
          onChange={(e) => setType(e.target.value as "LOAN" | "REPAYMENT")}
          options={[
            { value: "LOAN", label: "Loan (in)" },
            { value: "REPAYMENT", label: "Repayment (out)" },
          ]}
        />
        <Input
          label="Amount ($)"
          type="number"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
          required
        />
        <Input
          label="Date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </div>
      {error && (
        <p className="text-sm text-status-error mb-3">{error}</p>
      )}
      <Button type="submit" disabled={saving}>
        {saving ? "Saving..." : "Save Entry"}
      </Button>
    </form>
  );
}
