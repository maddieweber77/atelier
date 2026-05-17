"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export default function NewManufacturerPage() {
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
      country: form.get("country") as string || undefined,
      paymentTerms: form.get("paymentTerms") as string || undefined,
      currency: form.get("currency") as string || "USD",
      defaultLeadTimeDays: form.get("defaultLeadTimeDays") ? Number(form.get("defaultLeadTimeDays")) : undefined,
      defaultShippingDays: form.get("defaultShippingDays") ? Number(form.get("defaultShippingDays")) : undefined,
      notes: form.get("notes") as string || undefined,
    };

    const res = await fetch("/api/manufacturers", {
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

    const manufacturer = await res.json();
    window.location.href = `/manufacturers/${manufacturer.id}`;
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-3xl mb-8">New Manufacturer</h1>

      {error && (
        <div className="mb-6 p-3 bg-red-50 text-status-error text-sm rounded-sm border border-status-error/20">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Input name="name" label="Name" required />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input name="contactName" label="Contact Name" />
          <Input name="contactEmail" label="Contact Email" type="email" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input name="contactPhone" label="Phone" />
          <Input name="country" label="Country" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input name="currency" label="Currency" defaultValue="USD" />
          <Input name="defaultLeadTimeDays" label="Lead Time (days)" type="number" />
          <Input name="defaultShippingDays" label="Ship Time (days)" type="number" />
        </div>
        <Input name="paymentTerms" label="Payment Terms" placeholder="e.g., 50% deposit, 50% on ship" />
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
            {saving ? "Saving..." : "Create Manufacturer"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => window.history.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
