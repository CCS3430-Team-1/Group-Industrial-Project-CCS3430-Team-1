import type { HTMLAttributes } from "react";
import { cn } from "../utils/cn";

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

export interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
}

export function StatusBadge({ tone = "neutral", className, children, ...rest }: StatusBadgeProps) {
  return (
    <span className={cn("wl-badge", `wl-badge--${tone}`, className)} {...rest}>
      {children}
    </span>
  );
}
