"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";

const accountManagerOptions = [
  { value: "", label: "None" },
  { value: "Alex", label: "Alex" },
  { value: "Jordan", label: "Jordan" },
  { value: "Sam", label: "Sam" },
];

const pipelineOptions = [
  { value: "PROSPECT", label: "Prospect" },
  { value: "SAMPLING", label: "Sampling" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "CHURNED", label: "Churned" },
];

export default function NewClientPage() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const form = new FormData(e.currentTarget);
    const body = {
      name: form.get("name") as string,
      contactName: form.get("contactName") as string || undefined,
      contactEmail: form.get("contactEmail") as string || undefined,
      contactPhone: form.get("contactPhone") as string || undefined,
      pipelineStage: form.get("pipelineStage") as string || "PROSPECT",
      accountManager: form.get("accountManager") as string || undefined,
      paymentTerms: form.get("paymentTerms") as string || undefined,
      shippingAddress: {
        street: form.get("street") as string || "",
        city: form.get("city") as string || "",
        state: form.get("state") as string || "",
        zip: form.get("zip") as string || "",
      },
      notes: form.get("notes") as string || undefined,
    };

    const res = await fetch("/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Something went wrong");
      setSaving(false);
      return;
    }

    const client = await res.json();
    window.location.href = `/clients/${client.id}`;
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-3xl mb-8">New Client</h1>

      {error && (
        <div className="mb-6 p-3 bg-red-50 text-status-error text-sm rounded-sm border border-status-error/20">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Input name="name" label="Client Name" required placeholder="e.g., Deer Valley Resort" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input name="contactName" label="Contact Name" />
          <Input name="contactEmail" label="Email" type="email" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input name="contactPhone" label="Phone" />
          <Select name="accountManager" label="Account Manager" options={accountManagerOptions} defaultValue="" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select name="pipelineStage" label="Pipeline Stage" options={pipelineOptions} defaultValue="PROSPECT" />
          <Input name="paymentTerms" label="Payment Terms" placeholder="e.g., Net 30" />
        </div>

        <div>
          <p className="text-xs uppercase tracking-widest text-neutral-500 mb-3">Shipping Address</p>
          <div className="space-y-3">
            <Input name="street" placeholder="Street" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input name="city" placeholder="City" />
              <Input name="state" placeholder="State" />
              <Input name="zip" placeholder="ZIP" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs uppercase tracking-widest text-neutral-500">Notes</label>
          <textarea
            name="notes"
            rows={3}
            className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-sm focus:border-navy focus:outline-none focus:ring-1 focus:ring-lavender/30"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Create Client"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => window.history.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
