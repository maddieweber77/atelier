"use client";

import { Badge } from "@/components/ui/Badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { InvoiceStatusBadge } from "@/components/StatusBadge";
import { getDealOwnerBadge, type BoardOrder } from "./board-utils";

/**
 * Compact, tap-friendly card for a single order on mobile.
 *
 * Shows the essentials only — full details live on the order detail page,
 * one tap away. We deliberately avoid the dense info shown in <BoardCard>
 * (inline edits, drag handles, mfr-payment chips) because viewers on a
 * phone need scannability, not power-user density.
 */
export function MobileOrderCard({ order }: { order: BoardOrder }) {
  const owner = getDealOwnerBadge(order.dealOwner);
  const hasDeadline = !!order.specialDeadline;
  const overdue =
    hasDeadline && new Date(order.specialDeadline!) < new Date();

  return (
    <a
      href={`/orders/${order.id}`}
      className="block bg-white border border-neutral-200 rounded-sm p-3 hover:bg-lavender-50/40 transition-colors no-underline"
    >
      {/* Top row: order # + deal owner */}
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="font-mono text-xs text-navy">
          {order.orderNumber}
        </span>
        <span
          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-sm ${owner.className}`}
        >
          {owner.label}
        </span>
      </div>

      {/* Deal name (or em-dash) */}
      {order.dealName && (
        <p className="text-sm font-medium text-navy truncate">
          {order.dealName}
        </p>
      )}

      {/* Client name */}
      <p className="text-sm text-neutral-600 truncate mb-2">
        {order.client.name}
      </p>

      {/* Bottom row: total + invoice status + deadline */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {order.financials && (
            <span className="font-mono text-neutral-600">
              {formatCurrency(order.financials.invoiceTotal)}
            </span>
          )}
          <InvoiceStatusBadge status={order.invoiceStatus} />
        </div>
        {hasDeadline && (
          <span
            className={
              overdue
                ? "text-status-error font-medium whitespace-nowrap"
                : "text-neutral-500 whitespace-nowrap"
            }
          >
            {formatDate(order.specialDeadline)}
          </span>
        )}
      </div>

      {/* Drop-dead delivery deadline if set — its own line, color-coded */}
      {order.deliveryDeadline && (() => {
        const days = Math.floor(
          (new Date(order.deliveryDeadline).getTime() - new Date().getTime()) /
            (24 * 60 * 60 * 1000),
        );
        const cls =
          days < 0
            ? "text-status-error"
            : days <= 7
              ? "text-status-error"
              : days <= 21
                ? "text-status-warning"
                : "text-neutral-500";
        return (
          <p className={`text-[11px] mt-1 ${cls}`}>
            Drop-dead: {formatDate(order.deliveryDeadline)}
            <span className="ml-1">
              ({days < 0 ? `${Math.abs(days)}d overdue` : `${days}d`})
            </span>
          </p>
        );
      })()}

      {order.isSample && (
        <div className="mt-2">
          <Badge variant="lavender">Sample</Badge>
        </div>
      )}
    </a>
  );
}
