import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { PageIntro } from "@/components/landing/automation/Kit";

interface PageHeroProps {
  before: string;
  /** Kept for older call sites; the intro shows no icon. */
  icon?: LucideIcon;
  after?: string;
  description: string;
  children?: ReactNode;
}

/** Page intro in the home hero's look: centred title, one sentence. */
export function PageHero({
  before,
  after,
  description,
  children,
}: PageHeroProps) {
  return (
    <PageIntro
      title={after ? `${before} ${after}` : before}
      description={description}
    >
      {children}
    </PageIntro>
  );
}
