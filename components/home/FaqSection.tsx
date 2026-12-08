import { LandingFaq } from "@/components/landing/LandingFaq";
import type { FaqItem } from "@/types/content";

interface FaqSectionProps {
  items: FaqItem[];
  description: string;
  title?: string;
  defaultOpen?: string;
}

export function FaqSection({
  items,
  description,
  title = "Sıkça Sorulan Sorular",
  defaultOpen,
}: FaqSectionProps) {
  return (
    <LandingFaq
      items={items}
      eyebrow="SSS"
      title={title}
      description={description}
      cta="Ekiple konuşun"
      ctaHref="/contact"
      {...(defaultOpen ? { defaultOpen } : {})}
    />
  );
}
