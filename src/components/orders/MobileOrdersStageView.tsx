"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  BOARD_COLUMNS,
  groupOrdersByStatus,
  getExcludedOrders,
  type BoardOrder,
} from "./board-utils";
import { MobileOrderCard } from "./MobileOrderCard";

/**
 * Mobile-only deals view: stages as collapsible accordions.
 *
 * Replaces the desktop board view (horizontal drag-and-drop kanban) which
 * doesn't work well on a phone. Same data model — same stages, same order
 * cards — but stacked vertically with tap-to-expand sections.
 *
 * Search and filters are handled by the parent page; this component takes
 * the already-filtered list and groups it by production status.
 *
 * Stages that have no orders after filtering are still shown (collapsed,
 * with a "0" count) so the user can see the full pipeline at a glance.
 */
export function MobileOrdersStageView({ orders }: { orders: BoardOrder[] }) {
  const grouped = groupOrdersByStatus(orders);
  const excluded = getExcludedOrders(orders);

  // Start with all non-empty stages open. Stages with orders are likely
  // what the user wants to see; empty stages don't take up much room.
  // Track which stages are open via a Set for O(1) toggle.
  const initiallyOpen = new Set(
    BOARD_COLUMNS.filter((col) => (grouped[col.status] || []).length > 0).map(
      (col) => col.status,
    ),
  );
  const [openStages, setOpenStages] = useState<Set<string>>(initiallyOpen);
  const [showExcluded, setShowExcluded] = useState(false);

  function toggle(status: string) {
    setOpenStages((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }

  return (
    <div className="space-y-2">
      {BOARD_COLUMNS.map((col) => {
        const stageOrders = grouped[col.status] || [];
        const isOpen = openStages.has(col.status);
        const count = stageOrders.length;
        return (
          <div
            key={col.status}
            className="bg-white border border-neutral-200 rounded-sm overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggle(col.status)}
              className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-lavender-50/40 transition-colors"
              aria-expanded={isOpen}
              aria-controls={`stage-${col.status}`}
            >
              <span className="flex items-center gap-2">
                <span className="text-navy">
                  {isOpen ? (
                    <ChevronDown size={16} />
                  ) : (
                    <ChevronRight size={16} />
                  )}
                </span>
                <span className="text-sm font-medium text-navy">
                  {col.label}
                </span>
              </span>
              <span className="text-xs font-mono text-neutral-500">
                {count}
              </span>
            </button>
            {isOpen && (
              <div
                id={`stage-${col.status}`}
                className="border-t border-neutral-100 p-2 space-y-2 bg-neutral-50/50"
              >
                {count === 0 ? (
                  <p className="text-xs text-neutral-400 px-2 py-3 text-center">
                    No deals in this stage
                  </p>
                ) : (
                  stageOrders.map((order) => (
                    <MobileOrderCard key={order.id} order={order} />
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Excluded (ON_HOLD / CANCELLED) — collapsed by default to reduce noise */}
      {excluded.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-sm overflow-hidden opacity-80">
          <button
            type="button"
            onClick={() => setShowExcluded((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-lavender-50/40 transition-colors"
            aria-expanded={showExcluded}
          >
            <span className="flex items-center gap-2">
              <span className="text-neutral-500">
                {showExcluded ? (
                  <ChevronDown size={16} />
                ) : (
                  <ChevronRight size={16} />
                )}
              </span>
              <span className="text-sm font-medium text-neutral-500">
                On Hold / Cancelled
              </span>
            </span>
            <span className="text-xs font-mono text-neutral-500">
              {excluded.length}
            </span>
          </button>
          {showExcluded && (
            <div className="border-t border-neutral-100 p-2 space-y-2 bg-neutral-50/50">
              {excluded.map((order) => (
                <MobileOrderCard key={order.id} order={order} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
