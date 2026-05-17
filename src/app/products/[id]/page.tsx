"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { formatCurrency } from "@/lib/utils";

interface Product {
  id: string;
  name: string;
  productType: string;
  category: string;
  description: string | null;
  baseCost: number;
  basePrice: number;
  availableSizes: string[];
  moq: number;
  estimatedProductionDays: number | null;
  estimatedShippingDays: number | null;
  manufacturerSku: string | null;
  landedCostEstimate: number | null;
  notes: string | null;
  active: boolean;
  manufacturer: { id: string; name: string } | null;
  manufacturerId: string | null;
}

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

const categoryLabels: Record<string, string> = {
  WOMENS: "Women's",
  MENS: "Men's",
  UNISEX: "Unisex",
  CHILDRENS: "Children's",
  BABY: "Baby",
};

export default function ProductDetailPage() {
  const params = useParams();
  const [product, setProduct] = useState<Product | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [manufacturers, setManufacturers] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    fetch(`/api/products/${params.id}`).then((r) => r.json()).then(setProduct);
    fetch("/api/manufacturers").then((r) => r.json()).then(setManufacturers);
  }, [params.id]);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);

    const form = new FormData(e.currentTarget);
    const body = {
      name: form.get("name"),
      productType: form.get("productType"),
      category: form.get("category"),
      description: form.get("description") || null,
      baseCost: Number(form.get("baseCost")),
      basePrice: Number(form.get("basePrice")),
      manufacturerId: form.get("manufacturerId") || null,
      manufacturerSku: form.get("manufacturerSku") || null,
      moq: form.get("moq") ? Number(form.get("moq")) : 0,
      estimatedProductionDays: form.get("estimatedProductionDays") ? Number(form.get("estimatedProductionDays")) : null,
      estimatedShippingDays: form.get("estimatedShippingDays") ? Number(form.get("estimatedShippingDays")) : null,
      availableSizes: (form.get("availableSizes") as string)?.split(",").map((s) => s.trim()).filter(Boolean) || [],
      notes: form.get("notes") || null,
    };

    const res = await fetch(`/api/products/${params.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const updated = await res.json();
    setProduct({ ...product!, ...updated });
    setEditing(false);
    setSaving(false);
  }

  if (!product) return <p className="text-neutral-400">Loading...</p>;

  const margin = product.basePrice > 0 ? ((product.basePrice - product.baseCost) / product.basePrice) * 100 : 0;
  const mfrOptions = [{ value: "", label: "None" }, ...manufacturers.map((m) => ({ value: m.id, label: m.name }))];

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl">{product.name}</h1>
          <div className="flex items-center gap-3 mt-2">
            <Badge variant="lavender">{product.productType.toLowerCase()}</Badge>
            <Badge variant="default">{categoryLabels[product.category] || product.category}</Badge>
            {product.manufacturer && (
              <span className="text-sm text-neutral-500">
                by {product.manufacturer.name}
              </span>
            )}
          </div>
        </div>
        <Button variant="secondary" onClick={() => setEditing(!editing)}>
          {editing ? "Cancel" : "Edit"}
        </Button>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="space-y-5">
          <Input name="name" label="Name" defaultValue={product.name} required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select name="productType" label="Type" options={productTypeOptions} defaultValue={product.productType} />
            <Select name="category" label="Category" options={categoryOptions} defaultValue={product.category} />
            <Select name="manufacturerId" label="Manufacturer" options={mfrOptions} defaultValue={product.manufacturerId || ""} />
          </div>
          <Input name="description" label="Description" defaultValue={product.description || ""} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input name="baseCost" label="Base Cost ($)" type="number" step="0.01" defaultValue={product.baseCost} required />
            <Input name="basePrice" label="Base Price ($)" type="number" step="0.01" defaultValue={product.basePrice} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input name="moq" label="MOQ" type="number" defaultValue={product.moq || ""} />
            <Input name="estimatedProductionDays" label="Prod. Days" type="number" defaultValue={product.estimatedProductionDays || ""} />
            <Input name="estimatedShippingDays" label="Ship Days" type="number" defaultValue={product.estimatedShippingDays || ""} />
          </div>
          <Input name="manufacturerSku" label="Manufacturer SKU" defaultValue={product.manufacturerSku || ""} />
          <Input
            name="availableSizes"
            label="Sizes (comma-separated)"
            defaultValue={(product.availableSizes as string[])?.join(", ") || ""}
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-xs uppercase tracking-widest text-neutral-500">Notes</label>
            <textarea name="notes" rows={3} defaultValue={product.notes || ""} className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-sm focus:border-navy focus:outline-none focus:ring-1 focus:ring-lavender/30" />
          </div>
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</Button>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-8">
            <div className="bg-white border border-neutral-200 rounded-sm p-5">
              <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Cost</p>
              <p className="text-2xl font-serif">{formatCurrency(product.baseCost)}</p>
            </div>
            <div className="bg-white border border-neutral-200 rounded-sm p-5">
              <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Price</p>
              <p className="text-2xl font-serif">{formatCurrency(product.basePrice)}</p>
            </div>
            <div className="bg-white border border-neutral-200 rounded-sm p-5">
              <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Margin</p>
              <p className="text-2xl font-serif text-status-success">{margin.toFixed(0)}%</p>
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-sm p-5 space-y-3">
            {product.description && <p className="text-sm text-neutral-600">{product.description}</p>}
            <DetailRow label="MOQ" value={product.moq > 0 ? String(product.moq) : null} />
            <DetailRow label="Production Time" value={product.estimatedProductionDays ? `${product.estimatedProductionDays} days` : null} />
            <DetailRow label="Shipping Time" value={product.estimatedShippingDays ? `${product.estimatedShippingDays} days` : null} />
            <DetailRow label="Manufacturer SKU" value={product.manufacturerSku} />
            {(product.availableSizes as string[])?.length > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-neutral-500">Sizes</span>
                <div className="flex gap-1.5">
                  {(product.availableSizes as string[]).map((s) => (
                    <Badge key={s} variant="default">{s}</Badge>
                  ))}
                </div>
              </div>
            )}
          </div>

          {product.notes && (
            <div className="mt-6 bg-white border border-neutral-200 rounded-sm p-5">
              <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Notes</p>
              <p className="text-sm text-neutral-600">{product.notes}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-neutral-500">{label}</span>
      <span className="text-navy">{value || "—"}</span>
    </div>
  );
}
