"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/Table";
import { formatCurrency } from "@/lib/utils";

interface Product {
  id: string;
  name: string;
  productType: string;
  baseCost: number;
  basePrice: number;
  moq: number;
  active: boolean;
  manufacturer: { id: string; name: string } | null;
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        setProducts(data);
        setLoading(false);
      });
  }, []);

  function marginPct(cost: number, price: number): string {
    if (price === 0) return "—";
    return `${Math.round(((price - cost) / price) * 100)}%`;
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl">Products</h1>
        <Button onClick={() => (window.location.href = "/products/new")}>
          + New Product
        </Button>
      </div>

      <div className="bg-white border border-neutral-200 rounded-sm">
        <Table>
          <TableHeader>
            <TableHead>Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Manufacturer</TableHead>
            <TableHead className="text-right">Cost</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">Margin</TableHead>
            <TableHead className="text-right">MOQ</TableHead>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell className="text-neutral-400 py-8 text-center" colSpan={7}>
                  Loading...
                </TableCell>
              </TableRow>
            ) : products.length === 0 ? (
              <TableRow>
                <TableCell className="text-neutral-400 py-8 text-center" colSpan={7}>
                  No products yet.
                </TableCell>
              </TableRow>
            ) : (
              products.map((product) => (
                <TableRow
                  key={product.id}
                  onClick={() =>
                    (window.location.href = `/products/${product.id}`)
                  }
                >
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell>
                    <Badge variant="lavender">
                      {product.productType.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-neutral-500">
                    {product.manufacturer?.name || "—"}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCurrency(product.baseCost)}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCurrency(product.basePrice)}
                  </TableCell>
                  <TableCell className="text-right text-status-success font-mono">
                    {marginPct(product.baseCost, product.basePrice)}
                  </TableCell>
                  <TableCell className="text-right">
                    {product.moq || "—"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
