import Link from "next/link";

import {
  markBlue,
  markC,
  markD,
  markGray,
  markViewBox,
} from "@/components/brand/mark";
import { cn } from "@/lib/cn";

interface LogoMarkProps {
  className?: string;
  /** "dark" draws the gray half in white, for dark surfaces. */
  tone?: "light" | "dark";
}

/** Cael mark: a gray C and a blue D hooked into each other. */
export function LogoMark({ className, tone = "light" }: LogoMarkProps) {
  return (
    <svg
      viewBox={markViewBox}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
    >
      <path d={markC} fill={tone === "dark" ? "#ffffff" : markGray} />
      <path d={markD} fill={markBlue} />
    </svg>
  );
}

interface LogoProps {
  className?: string;
  size?: "md" | "lg";
}

export function Logo({ className, size = "md" }: LogoProps) {
  return (
    <Link
      href="/"
      aria-label="Cael AI Sales Agent, ana sayfa"
      className={cn(
        "inline-flex min-h-11 items-center gap-2.5 rounded-xl",
        className,
      )}
    >
      <LogoMark className={size === "lg" ? "size-12" : "size-9"} />
      <span
        className={cn(
          "font-display font-semibold tracking-tight whitespace-nowrap",
          size === "lg"
            ? "text-[1.375rem] sm:text-[1.75rem] lg:max-xl:text-[1.375rem]"
            : "text-lg",
        )}
      >
        Cael
        <span className={cn("font-light", size === "md" && "max-xl:hidden")}>
          {" "}
          AI Sales Agent
        </span>
      </span>
    </Link>
  );
}
