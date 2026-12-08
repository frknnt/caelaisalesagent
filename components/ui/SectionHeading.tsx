import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

interface SectionHeadingProps {
  /** Heading text, split around the inline icon when one is given. */
  before: string;
  icon?: LucideIcon;
  after?: string;
  description?: string;
  align?: "center" | "left";
  level?: 1 | 2;
  id?: string;
  className?: string;
  wide?: boolean;
}

export function SectionHeading({
  before,
  after,
  description,
  align = "center",
  level = 2,
  id,
  className,
  wide = false,
}: SectionHeadingProps) {
  const Heading = level === 1 ? "h1" : "h2";
  const centered = align === "center";

  return (
    <div
      className={cn(
        centered && "mx-auto text-center",
        level === 1 ? "max-w-[68rem]" : wide ? "max-w-5xl" : "max-w-3xl",
        className,
      )}
    >
      <Heading
        id={id}
        className={cn(
          "font-medium tracking-[-0.04em] text-balance",
          level === 1 ? "display-lg" : "display-md",
        )}
      >
        {after ? `${before} ${after}` : before}
      </Heading>
      {description ? (
        <p
          className={cn(
            "text-body mt-4 text-[1.0625rem] text-balance",
            centered && "mx-auto",
            "max-w-[44rem]",
          )}
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}
