import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

interface PageContainerProps {
  children: ReactNode;
  className?: string;
  width?: "wide" | "text" | "faq";
}

const widths = {
  wide: "max-w-[70rem]",
  text: "max-w-[50rem]",
  faq: "max-w-[57rem]",
};

export function PageContainer({
  children,
  className,
  width = "wide",
}: PageContainerProps) {
  return (
    <div
      data-page-container={width}
      className={cn("mx-auto w-full px-5 sm:px-8", widths[width], className)}
    >
      {children}
    </div>
  );
}
