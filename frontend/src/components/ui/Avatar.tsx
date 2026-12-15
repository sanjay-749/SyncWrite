"use client";

import { cn, getInitials } from "@/lib/utils";

interface AvatarProps {
  name: string;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  title?: string;
}

export function Avatar({ name, color = "#2563EB", size = "md", className, title }: AvatarProps) {
  const sizes = {
    xs: "h-6 w-6 text-[10px]",
    sm: "h-7 w-7 text-xs",
    md: "h-8 w-8 text-xs",
    lg: "h-11 w-11 text-sm",
  };

  return (
    <span
      title={title || name}
      style={{ backgroundColor: color }}
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold text-white shrink-0 select-none ring-2 ring-white",
        sizes[size],
        className
      )}
    >
      {getInitials(name)}
    </span>
  );
}
