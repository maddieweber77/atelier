"use client";

import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { BoardCard } from "./BoardCard";
import {
  sortByStageEntered,
  type BoardOrder,
  type SortDir,
} from "./board-utils";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

const statusVariant: Record<string, BadgeVariant> = {
  DESIGN_IN_PROGRESS: "lavender",
  DESIGN_APPROVED: "blue",
  SAMPLING: "blue",
  IN_PRODUCTION: "navy",
  SHIPPED: "success",
  DELIVERED: "success",
};

export function BoardColumn({
  status,
  label,
  orders,
  onOwnerChange,
}: {
  status: string;
  label: string;
  orders: BoardOrder[];
  onOwnerChange?: (orderId: string, value: string | null) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: status });
  // null = default ordering (whatever the parent provides)
  // "desc" = newest first (most recently entered this stage)
  // "asc"  = oldest first (longest in this stage)
  const [sortDir, setSortDir] = useState<SortDir>(null);

  function cycleSort() {
    setSortDir((prev) =>
      prev === null ? "desc" : prev === "desc" ? "asc" : null,
    );
  }

  const displayedOrders = sortByStageEntered(orders, sortDir);

  const SortIcon =
    sortDir === "desc" ? ArrowDown : sortDir === "asc" ? ArrowUp : ArrowUpDown;
  const sortLabel =
    sortDir === "desc"
      ? "Sorted newest first — click for oldest first"
      : sortDir === "asc"
        ? "Sorted oldest first — click to clear sort"
        : "Sort by date entered this stage";

  return (
    <div
      ref={setNodeRef}
      className={`min-w-[280px] max-w-[280px] flex-shrink-0 bg-neutral-50 border rounded-sm flex flex-col ${
        isOver ? "border-periwinkle bg-lavender-50/20" : "border-neutral-200"
      }`}
    >
      {/* Column header */}
      <div className="p-3 border-b border-neutral-200">
        <div className="flex items-center justify-between gap-2">
          <Badge variant={statusVariant[status] || "default"}>{label}</Badge>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleSort}
              aria-label={sortLabel}
              title={sortLabel}
              className={`p-0.5 rounded-sm transition-colors ${
                sortDir
                  ? "text-navy bg-lavender-50 hover:bg-lavender-100"
                  : "text-neutral-400 hover:text-navy hover:bg-lavender-50"
              }`}
            >
              <SortIcon size={13} />
            </button>
            <span className="text-xs font-mono text-neutral-400">{orders.length}</span>
          </div>
        </div>
      </div>

      {/* Cards */}
      <SortableContext items={displayedOrders.map((o) => o.id)} strategy={verticalListSortingStrategy}>
        <div className="p-2 space-y-2 flex-1 overflow-y-auto min-h-[100px]">
          {displayedOrders.length === 0 ? (
            <div className="border border-dashed border-neutral-300 rounded-sm p-4 text-center">
              <p className="text-xs text-neutral-400">No orders</p>
            </div>
          ) : (
            displayedOrders.map((order) => (
              <BoardCard key={order.id} order={order} onOwnerChange={onOwnerChange} />
            ))
          )}
        </div>
      </SortableContext>
    </div>
  );
}
