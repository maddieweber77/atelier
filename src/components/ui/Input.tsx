import { cn } from "@/lib/utils";
import { InputHTMLAttributes, forwardRef } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, id, ...props }, ref) => {
    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={id}
            className="text-xs uppercase tracking-widest text-neutral-500"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={id}
          className={cn(
            "w-full px-3 py-2 text-sm bg-white border rounded-sm transition-colors",
            "border-neutral-300 focus:border-blue focus:outline-none focus:ring-2 focus:ring-periwinkle/40",
            "placeholder:text-neutral-400",
            error && "border-status-error",
            className
          )}
          {...props}
        />
        {error && <p className="text-xs text-status-error">{error}</p>}
      </div>
    );
  }
);

Input.displayName = "Input";
