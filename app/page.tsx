import { AutomationHome } from "@/components/landing/AutomationHome";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Cael AI Sales Agent — Konuşmaları Satışa Dönüştürün",
  absoluteTitle: true,
  description:
    "Lead'lerle anında konuşan, niyeti nitelendiren, takibi otomatikleştiren ve toplantıyı takviminize yazan yapay zekâ satış temsilcisi.",
  path: "/",
});

export default function HomePage() {
  return <AutomationHome />;
}
