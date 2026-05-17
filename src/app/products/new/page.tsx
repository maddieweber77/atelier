"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";

const productTypeOptions = [
  { value: "PAJAMAS", label: "Pajamas" },
  { value: "SWEATER", label: "Sweater" },
  { value: "POLO", label: "Polo" },
  { value: "DRESS", label: "Dress" },
  { value: "ROBE", label: "Robe" },
  { value: "OTHER", label: "Other" },
];

const categoryOptions = [
  { value: "WOMENS", label: "Women's" },
  { value: "MENS", label: "Men's" },
  { value: "UNISEX", label: "Unisex" },
  { value: "CHILDRENS", label: "Children's" },
  { value: "BABY", label: "Baby" },
];

export default function NewProductPage() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [manufacturers, setManufacturers] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    fetch("/api/manufacturers").then((r) => r.json()).then(setManufacturers);
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const form = new FormData(e.currentTarget);
    const body = {
      name: form.get("name") as string,
      productType: form.get("productType") as string,
      category: form.get("category") as string || "UNISEX",
      description: form.get("description") as string || undefined,
      baseCost: Number(form.get("baseCost")),
      basePrice: Number(form.get("basePrice")),
      manufacturerId: form.get("manufacturerId") as string || undefined,
      manufacturerSku: form.get("manufacturerSku") as string || undefined,
      moq: form.get("moq") ? Number(form.get("moq")) : 0,
      estimatedProductionDays: form.get("estimatedProductionDays") ? Number(form.get("estimatedProductionDays")) : undefined,
      estimatedShippingDays: form.get("estimatedShippingDays") ? Number(form.get("estimatedShippingDays")) : undefined,
      availableSizes: (form.get("availableSizes") as string)?.split(",").map((s) => s.trim()).filter(Boolean) || [],
      notes: form.get("notes") as string || undefined,
    };

    const res = await fetch("/api/products", {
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

    const product = await res.json();
    window.location.href = `/products/${product.id}`;
  }

  const mfrOptions = [
    { value: "", label: "None" },
    ...manufacturers.map((m) => ({ value: m.id, label: m.name })),
  ];

  return (
    <div className="max-w-xl">
      <h1 className="text-3xl mb-8">New Product</h1>

      {error && (
        <div className="mb-6 p-3 bg-red-50 text-status-error text-sm rounded-sm border border-status-error/20">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Input name="name" label="Product Name" required placeholder="e.g., Long Sleeve Pajama Set" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select name="productType" label="Type" options={productTypeOptions} defaultValue="PAJAMAS" />
          <Select name="category" label="Category" options={categoryOptions} defaultValue="UNISEX" />
          <Select name="manufacturerId" label="Manufacturer" options={mfrOptions} />
        </div>
        <Input name="description" label="Description" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input name="baseCost" label="Base Cost ($)" type="number" step="0.01" required placeholder="15.00" />
          <Input name="basePrice" label="Base Price ($)" type="number" step="0.01" required placeholder="45.00" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input name="moq" label="MOQ" type="number" placeholder="0" />
          <Input name="estimatedProductionDays" label="Prod. Days" type="number" />
          <Input name="estimatedShippingDays" label="Ship Days" type="number" />
        </div>
        <Input name="manufacturerSku" label="Manufacturer SKU" />
        <Input name="availableSizes" label="Sizes (comma-separated)" placeholder="XS, S, M, L, XL, XXL" />

        <div className="flex flex-col gap-1.5">
          <label className="text-xs uppercase tracking-widest text-neutral-500">Notes</label>
          <textarea name="notes" rows={3} className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-sm focus:border-navy focus:outline-none focus:ring-1 focus:ring-lavender/30" />
        </div>

        <div className="flex gap-3 pt-2">
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Create Product"}</Button>
          <Button type="button" variant="secondary" onClick={() => window.history.back()}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
