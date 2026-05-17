"use client";

import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Badge } from "@/components/ui/Badge";
import { formatCurrency } from "@/lib/utils";
import type { BoardOrder } from "./board-utils";
import {
  getProductionDaysIndicator,
  getDeliveredOverdueIndicator,
  getDealOwnerBadge,
  DEAL_OWNER_OPTIONS,
  getMfrPaymentState,
  shouldShowMfrPayment,
  amountOwedToMfr,
  isMfrPaymentBlocker,
  shouldSuppressInvoiceFlag,
} from "./board-utils";

export function BoardCard({
  order,
  onOwnerChange,
}: {
  order: BoardOrder;
  onOwnerChange?: (orderId: string, value: string | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: order.id,
    data: { status: order.productionStatus },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isOverdue = order.specialDeadline && new Date(order.specialDeadline) < new Date();

  // Show invoice status prominently for later pipeline stages.
  // Samples without an explicit invoice are intentionally unbilled — don't nag.
  const LATER_STAGES = ["IN_PRODUCTION", "MANUFACTURER_PAID", "SHIPPED", "DELIVERED"];
  const suppressInvoiceFlag = shouldSuppressInvoiceFlag(order);
  const showInvoiceStatus =
    LATER_STAGES.includes(order.productionStatus) && !suppressInvoiceFlag;
  const showSampleTag = order.isSample && LATER_STAGES.includes(order.productionStatus);

  const invoicePaid = order.invoiceStatus === "INVOICE_PAID";
  const invoiceSent = order.invoiceStatus === "INVOICE_SENT" || order.invoiceStatus === "INVOICE_OVERDUE";
  const invoiceOverdue = order.invoiceStatus === "INVOICE_OVERDUE";
  const notInvoiced = order.invoiceStatus === "NOT_INVOICED" || order.invoiceStatus === "INVOICE_DRAFTED";

  const productionIndicator = getProductionDaysIndicator(order);
  const deliveredOverdue = getDeliveredOverdueIndicator(order);
  const ownerBadge = getDealOwnerBadge(order.dealOwner);
  const showMfrPayment = shouldShowMfrPayment(order.productionStatus) && !!order.financials;
  const mfrPaymentState = order.financials ? getMfrPaymentState(order.financials) : null;
  const mfrOwed = order.financials ? amountOwedToMfr(order.financials) : 0;
  const mfrBlocker = isMfrPaymentBlocker(order);
  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);

  function pickOwner(value: string) {
    setOwnerMenuOpen(false);
    onOwnerChange?.(order.id, value || null);
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => (window.location.href = `/orders/${order.id}`)}
      className={`bg-white border rounded-sm p-3 cursor-grab active:cursor-grabbing shadow-sm hover:bg-lavender-50/30 transition-colors ${
        isDragging ? "opacity-50 shadow-md" : ""
      } ${
        showInvoiceStatus && invoicePaid
          ? "border-green-300/60"
          : showInvoiceStatus && invoiceOverdue
          ? "border-status-error/40"
          : showInvoiceStatus && notInvoiced
          ? "border-amber-300/60"
          : "border-neutral-200"
      }`}
    >
      {/* Row 1: Order number + type + production timer */}
      <div className="flex items-center justify-between mb-1">
        <span className="font-mono text-sm text-navy font-medium">{order.orderNumber}</span>
        <div className="flex items-center gap-1.5">
          {showSampleTag && (
            <span
              className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-sm bg-lavender-50 text-navy"
              title="This deal is a sample — invoice flagging is suppressed"
            >
              Sample
            </span>
          )}
          {productionIndicator && (
            <span
              className="text-xs font-bold font-mono px-1.5 py-0.5 rounded-sm"
              style={{ color: productionIndicator.color, backgroundColor: `${productionIndicator.color}15` }}
              title={`${productionIndicator.days} days in production`}
            >
              {productionIndicator.label}
            </span>
          )}
          {order.orderType === "REORDER" && (
            <Badge variant="blue">Reorder</Badge>
          )}
        </div>
      </div>

      {/* Manufacturer payment tag — only for in-production → delivered stages.
          Unpaid + IN_PRODUCTION is a blocker (mfr won't start) → render bright red. */}
      {showMfrPayment && mfrPaymentState && mfrPaymentState !== "NO_COST" && (
        <div className="mb-1">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-sm ${
              mfrBlocker
                ? "bg-red-50 text-status-error border border-status-error/40"
                : mfrPaymentState === "PAID_IN_FULL"
                ? "bg-green-50 text-status-success"
                : mfrPaymentState === "PARTIAL"
                ? "bg-amber-50 text-status-warning"
                : "bg-neutral-100 text-neutral-600"
            }`}
            title={
              mfrBlocker
                ? `BLOCKING: ${formatCurrency(order.financials!.manufacturerCostTotal)} unpaid — manufacturer won't start`
                : mfrPaymentState === "PAID_IN_FULL"
                ? "Manufacturer paid in full"
                : mfrPaymentState === "PARTIAL"
                ? `${formatCurrency(mfrOwed)} still owed to manufacturer`
                : `${formatCurrency(order.financials!.manufacturerCostTotal)} owed to manufacturer`
            }
          >
            {mfrBlocker && (
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-status-error" />
            )}
            Mfr:{" "}
            {mfrPaymentState === "PAID_IN_FULL"
              ? "Paid in full"
              : mfrPaymentState === "PARTIAL"
              ? `Partial — ${formatCurrency(mfrOwed)} owed`
              : mfrBlocker
              ? "Unpaid — BLOCKING"
              : "Unpaid"}
          </span>
        </div>
      )}

      {/* Deal owner — inline editable */}
      <div
        className="relative mb-1"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setOwnerMenuOpen((v) => !v)}
          aria-label={`Deal owner: ${ownerBadge.label}. Click to change.`}
          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-sm transition-opacity hover:opacity-80 ${ownerBadge.className}`}
        >
          {ownerBadge.label}
          <span className="ml-1 opacity-60">▾</span>
        </button>
        {ownerMenuOpen && (
          <div className="absolute z-10 mt-1 left-0 bg-white border border-neutral-200 rounded-sm shadow-md py-1 min-w-[110px]">
            {DEAL_OWNER_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => pickOwner(opt.value)}
                className="block w-full text-left px-3 py-1.5 text-xs text-neutral-700 hover:bg-neutral-50"
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Row 2: Client name + deal name */}
      <p className="text-sm font-medium text-neutral-800">
        {order.client.name}{order.dealName ? ` — ${order.dealName}` : ""}
      </p>

      {/* Row 3: Manufacturer */}
      <p className="text-xs text-neutral-400 truncate">
        {order.manufacturer?.name || "—"}
      </p>

      {/* Invoice status banner — prominent for later stages */}
      {showInvoiceStatus && (
        <div className={`mt-2 px-2 py-1.5 rounded-sm text-xs font-medium flex items-center gap-1.5 ${
          invoicePaid
            ? "bg-green-50 text-status-success"
            : invoiceOverdue
            ? "bg-red-50 text-status-error"
            : invoiceSent
            ? "bg-periwinkle-50 text-blue"
            : "bg-amber-50 text-status-warning"
        }`}>
          <span className={`inline-block w-2 h-2 rounded-full ${
            invoicePaid
              ? "bg-status-success"
              : invoiceOverdue
              ? "bg-status-error"
              : invoiceSent
              ? "bg-blue"
              : "bg-status-warning"
          }`} />
          {invoicePaid
            ? `Paid${order.financials && order.financials.invoiceTotal > 0 ? ` — ${formatCurrency(order.financials.invoiceTotal)}` : ""}`
            : invoiceOverdue
            ? `Overdue${order.financials && order.financials.invoiceTotal > 0 ? ` — ${formatCurrency(order.financials.invoiceTotal)}` : ""}`
            : invoiceSent
            ? `Invoiced${order.financials && order.financials.invoiceTotal > 0 ? ` — ${formatCurrency(order.financials.invoiceTotal)}` : ""}`
            : "Not Invoiced"
          }
        </div>
      )}

      {/* Delivered overdue payment flag */}
      {deliveredOverdue && (
        <div className="mt-2 px-2 py-1.5 rounded-sm text-xs font-medium flex items-center gap-1.5 bg-red-50 text-status-error">
          <span className="inline-block w-2 h-2 rounded-full bg-status-error" />
          {deliveredOverdue.label}
        </div>
      )}

      {/* Invoice total for early stages (no banner) */}
      {!showInvoiceStatus && order.financials && order.financials.invoiceTotal > 0 && (
        <p className="text-sm font-mono text-neutral-600 mt-1">
          {formatCurrency(order.financials.invoiceTotal)}
        </p>
      )}

      {/* Row 5: Estimated ship date */}
      {order.estimatedShipDate && (
        <p className="text-xs text-neutral-400 mt-1">
          Est. Ship: {new Date(order.estimatedShipDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </p>
      )}

      {/* Row 6: Special deadline warning */}
      {order.specialDeadline && (
        <p className={`text-xs mt-1 ${isOverdue ? "text-status-error font-medium" : "text-neutral-400"}`}>
          Deadline: {new Date(order.specialDeadline).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          {isOverdue && " (past due)"}
        </p>
      )}

      {/* Target delivery date — only shown for orders currently in production.
          Red when within 3 weeks (or overdue). Bolded so it pops on the card. */}
      {["IN_PRODUCTION", "MANUFACTURER_PAID"].includes(order.productionStatus) &&
        order.deliveryDeadline &&
        (() => {
          const days = Math.floor(
            (new Date(order.deliveryDeadline).getTime() - new Date().getTime()) /
              (24 * 60 * 60 * 1000),
          );
          const urgent = days <= 21;
          return (
            <p
              className={`text-xs mt-1 font-medium ${
                urgent ? "text-status-error" : "text-neutral-500"
              }`}
            >
              Target: {new Date(order.deliveryDeadline).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              <span className="ml-1 font-normal">
                ({days < 0 ? `${Math.abs(days)}d overdue` : `${days}d`})
              </span>
            </p>
          );
        })()}

      {/* Follow-up indicator */}
      {order.clientActionRequired && (
        <div className={`mt-2 px-2 py-1.5 rounded-sm text-xs font-medium flex items-center gap-1.5 ${
          order.clientNextFollowup && new Date(order.clientNextFollowup) < new Date()
            ? "bg-red-50 text-status-error"
            : "bg-amber-50 text-status-warning"
        }`}>
          <span className={`inline-block w-2 h-2 rounded-full ${
            order.clientNextFollowup && new Date(order.clientNextFollowup) < new Date()
              ? "bg-status-error"
              : "bg-status-warning"
          }`} />
          {order.clientNextFollowup && new Date(order.clientNextFollowup) < new Date()
            ? "Follow-up overdue"
            : "Waiting on client"
          }
          {order.clientActionType && (
            <span className="font-normal opacity-70"> · {order.clientActionType.replace(/_/g, " ").toLowerCase()}</span>
          )}
          {order.clientFollowupCount > 0 && (
            <span className="font-normal opacity-70"> · {order.clientFollowupCount} follow-up{order.clientFollowupCount !== 1 ? "s" : ""}</span>
          )}
        </div>
      )}

      {/* Line items count */}
      <p className="text-xs text-neutral-300 mt-1">{order._count.lineItems} item{order._count.lineItems !== 1 ? "s" : ""}</p>
    </div>
  );
}
