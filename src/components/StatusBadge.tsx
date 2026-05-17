import { Badge } from "@/components/ui/Badge";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

const productionStatusMap: Record<string, { label: string; variant: BadgeVariant }> = {
  CONFIRMED_INTEREST: { label: "Confirmed Interest", variant: "default" },
  MEETING_SET: { label: "Meeting Set", variant: "lavender" },
  DESIGN_IN_PROGRESS: { label: "Design In Progress", variant: "lavender" },
  DESIGN_APPROVED: { label: "Waiting for Approval", variant: "blue" },
  SAMPLING: { label: "Sampling", variant: "blue" },
  IN_PRODUCTION: { label: "In Production", variant: "navy" },
  MANUFACTURER_PAID: { label: "Manufacturer Paid", variant: "navy" },
  SHIPPED: { label: "Shipped", variant: "success" },
  DELIVERED: { label: "Delivered", variant: "success" },
  CANCELLED: { label: "Cancelled", variant: "error" },
  ON_HOLD: { label: "On Hold", variant: "warning" },
  STALE: { label: "Stale", variant: "default" },
};

const invoiceStatusMap: Record<string, { label: string; variant: BadgeVariant }> = {
  NOT_INVOICED: { label: "Not Invoiced", variant: "default" },
  INVOICE_DRAFTED: { label: "Invoice Drafted", variant: "lavender" },
  INVOICE_SENT: { label: "Invoice Sent", variant: "blue" },
  INVOICE_OVERDUE: { label: "Overdue", variant: "error" },
  INVOICE_PAID: { label: "Paid", variant: "success" },
  INVOICE_CANCELLED: { label: "Cancelled", variant: "error" },
};

export function ProductionStatusBadge({ status }: { status: string }) {
  const config = productionStatusMap[status] ?? { label: status, variant: "default" as BadgeVariant };
  return <Badge variant={config.variant}>{config.label}</Badge>;
}

export function InvoiceStatusBadge({ status }: { status: string }) {
  const config = invoiceStatusMap[status] ?? { label: status, variant: "default" as BadgeVariant };
  return <Badge variant={config.variant}>{config.label}</Badge>;
}
