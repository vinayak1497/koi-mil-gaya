import * as React from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "success";
type Size = "default" | "lg";

const variants: Record<Variant, string> = {
  primary:
    "bg-saffron-600 text-white hover:bg-saffron-700 active:bg-saffron-800 shadow-sm",
  secondary:
    "bg-white text-ink border border-saffron-200 hover:bg-saffron-50",
  ghost: "bg-transparent text-saffron-700 hover:bg-saffron-50",
  success: "bg-emerald-600 text-white hover:bg-emerald-700",
};

const sizes: Record<Size, string> = {
  default: "h-11 px-5 text-base",
  lg: "h-14 px-6 text-lg",
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "default", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold",
        "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron-400",
        "disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  )
);
Button.displayName = "Button";
