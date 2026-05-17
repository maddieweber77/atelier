import { cn } from "@/lib/utils";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  default: "bg-neutral-100 text-neutral-600",
  navy: "bg-navy-100 text-navy",
  blue: "bg-periwinkle-50 text-blue",
  lavender: "bg-lavender-50 text-navy",
  success: "bg-green-50 text-status-success",
  warning: "bg-amber-50 text-status-warning",
  error: "bg-red-50 text-status-error",
};

export function Badge({ children, variant = "default", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-sm",
        variantStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
