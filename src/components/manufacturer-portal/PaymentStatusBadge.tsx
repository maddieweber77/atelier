import { Badge } from "@/components/ui/Badge";
import { formatCurrency } from "@/lib/utils";

interface PaymentStatusBadgeProps {
  manufacturerCostTotal: number;
  manufacturerPaid: boolean;
  manufacturerAmountPaid: number;
}

export function PaymentStatusBadge({
  manufacturerCostTotal,
  manufacturerPaid,
  manufacturerAmountPaid,
}: PaymentStatusBadgeProps) {
  if (manufacturerPaid || manufacturerAmountPaid >= manufacturerCostTotal) {
    return <Badge variant="success">Paid in Full</Badge>;
  }

  if (manufacturerAmountPaid > 0) {
    const owed = manufacturerCostTotal - manufacturerAmountPaid;
    return (
      <Badge variant="warning">
        Partial &mdash; {formatCurrency(owed)} owed
      </Badge>
    );
  }

  return <Badge variant="default">Unpaid</Badge>;
}
