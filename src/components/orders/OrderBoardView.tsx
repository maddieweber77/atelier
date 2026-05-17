"use client";

import { useState } from "react";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragOverlay,
} from "@dnd-kit/core";
import { Badge } from "@/components/ui/Badge";
import { BoardColumn } from "./BoardColumn";
import { BoardCard } from "./BoardCard";
import {
  BOARD_COLUMNS,
  groupOrdersByStatus,
  getExcludedOrders,
  isValidDrop,
  type BoardOrder,
} from "./board-utils";

export function OrderBoardView({
  orders: serverOrders,
  onStatusChange,
}: {
  orders: BoardOrder[];
  onStatusChange: () => void;
}) {
  const [activeOrder, setActiveOrder] = useState<BoardOrder | null>(null);
  const [showExcluded, setShowExcluded] = useState(false);
  // Optimistic overrides: orderId → new productionStatus (applied immediately on drag)
  const [optimisticMoves, setOptimisticMoves] = useState<Record<string, string>>({});
  // Optimistic overrides: orderId → new dealOwner (null = Other), applied immediately on pick
  const [optimisticOwners, setOptimisticOwners] = useState<Record<string, string | null>>({});

  // Apply optimistic moves and owner picks on top of server data so the UI
  // reflects the user's choice before the PUT round-trips.
  const orders = serverOrders.map((o) => {
    let next = o;
    if (optimisticMoves[o.id]) next = { ...next, productionStatus: optimisticMoves[o.id] };
    if (Object.prototype.hasOwnProperty.call(optimisticOwners, o.id)) {
      next = { ...next, dealOwner: optimisticOwners[o.id] };
    }
    return next;
  });

  async function handleOwnerChange(orderId: string, value: string | null) {
    // Optimistic — flip the badge immediately
    setOptimisticOwners((prev) => ({ ...prev, [orderId]: value }));
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dealOwner: value }),
      });
      if (res.ok) {
        // Server confirmed — drop the override so the refetched data takes over
        setOptimisticOwners((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        onStatusChange();
      } else {
        // Revert — re-fetch will restore the original value
        setOptimisticOwners((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        onStatusChange();
      }
    } catch {
      setOptimisticOwners((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      onStatusChange();
    }
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor)
  );

  const columns = groupOrdersByStatus(orders);
  const excluded = getExcludedOrders(orders);

  async function handleDragEnd(event: DragEndEvent) {
    setActiveOrder(null);
    const { active, over } = event;
    if (!over) return;

    const orderId = active.id as string;
    let newStatus = over.id as string;

    // If dropped on a card (not a column), find which column that card is in
    if (!isValidDrop(newStatus)) {
      const targetOrder = orders.find((o) => o.id === newStatus);
      if (targetOrder) {
        // Use the target card's column as the drop target
        const effectiveStatus = targetOrder.productionStatus === "MANUFACTURER_PAID"
          ? "IN_PRODUCTION"
          : targetOrder.productionStatus;
        newStatus = effectiveStatus;
      }
    }

    // Find the order's current status
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    // Same column — no-op
    if (order.productionStatus === newStatus) return;

    // Invalid target
    if (!isValidDrop(newStatus)) return;

    // Optimistic update — move the card immediately in the UI
    setOptimisticMoves((prev) => ({ ...prev, [orderId]: newStatus }));

    // Then persist to server in the background
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productionStatus: newStatus, _user: "demo-admin" }),
      });
      if (res.ok) {
        // Clear optimistic override — server data will now reflect the change
        setOptimisticMoves((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        onStatusChange();
      } else {
        // Revert optimistic update on failure
        setOptimisticMoves((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        onStatusChange();
      }
    } catch {
      // Revert optimistic update on error
      setOptimisticMoves((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      onStatusChange();
    }
  }

  function handleDragStart(event: { active: { id: string | number } }) {
    const order = orders.find((o) => o.id === event.active.id);
    setActiveOrder(order || null);
  }

  return (
    <div>
      {/* Board columns */}
      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-3 overflow-x-auto pb-4" style={{ minHeight: "400px" }}>
          {BOARD_COLUMNS.map((col) => (
            <BoardColumn
              key={col.status}
              status={col.status}
              label={col.label}
              orders={columns[col.status] || []}
              onOwnerChange={handleOwnerChange}
            />
          ))}
        </div>

        {/* Drag overlay — shows the card being dragged */}
        <DragOverlay>
          {activeOrder ? (
            <div className="opacity-90 rotate-2">
              <BoardCard order={activeOrder} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Excluded orders (ON_HOLD / CANCELLED) */}
      {excluded.length > 0 && (
        <div className="mt-6">
          <button
            onClick={() => setShowExcluded(!showExcluded)}
            className="text-xs text-neutral-400 hover:text-neutral-600 transition-colors"
          >
            {showExcluded ? "▼" : "▶"} On Hold / Cancelled ({excluded.length})
          </button>
          {showExcluded && (
            <div className="mt-2 grid grid-cols-4 gap-2">
              {excluded.map((order) => (
                <div
                  key={order.id}
                  onClick={() => (window.location.href = `/orders/${order.id}`)}
                  className="bg-white border border-neutral-200 rounded-sm p-3 opacity-60 hover:opacity-100 cursor-pointer transition-opacity"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-sm">{order.orderNumber}</span>
                    <Badge variant={order.productionStatus === "CANCELLED" ? "error" : "warning"}>
                      {order.productionStatus === "CANCELLED" ? "Cancelled" : "On Hold"}
                    </Badge>
                  </div>
                  <p className="text-sm text-neutral-600 truncate">{order.client.name}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
