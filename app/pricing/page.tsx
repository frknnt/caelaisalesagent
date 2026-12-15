import { Check, Minus } from "lucide-react";
import Link from "next/link";

import {
  IndexedPageHeader,
  IndexedPageIntro,
  IndexedPageLayout,
  IndexedPageSection,
} from "@/components/layout/IndexedPage";
import { PlanCatalog } from "@/components/pricing/PlanCatalog";
import {
  cardLimitMetrics,
  limitValue,
  publishedPlans,
} from "@/lib/billing/catalog";
import { loadPublicCatalog } from "@/lib/billing/catalog-repository";
import { pricingFaq } from "@/data/faq";
import {
  INCLUDED,
  NOT_INCLUDED,
  pricingPlans,
  pricingRows,
} from "@/data/pricing";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Fiyatlar",
  description:
    "İlk ajanınızı ücretsiz kurun. Team ve Scale planları ajan, kanal ve konuşma sayısına göre fiyatlandırılır.",
  path: "/pricing",
});

// Prices come from the database catalog; refresh it at most once a minute
// (a panel change also revalidates this page).
export const revalidate = 60;

const toc = [
  { id: "planlar", nav: "Planlar" },
  { id: "karsilastirma", nav: "Karşılaştırma" },
  { id: "sorular", nav: "Sık sorulanlar" },
];

function CellValue({ value }: { value: string }) {
  if (value === INCLUDED)
    return (
      <span className="inline-flex items-center gap-2 font-medium">
        <Check className="size-5 text-[#141517]" aria-hidden="true" />
        {INCLUDED}
      </span>
    );
  if (value === NOT_INCLUDED)
    return (
      <span className="inline-flex items-center gap-2 text-[#8a8f98]">
        <Minus className="size-5" aria-hidden="true" />
        {NOT_INCLUDED}
      </span>
    );
  return <span className="font-medium">{value}</span>;
}

export default async function PricingPage() {
  const catalog = publishedPlans(await loadPublicCatalog());
  // Comparison follows the published catalog when there is one.
  const columns = catalog
    ? catalog.plans.map((plan) => ({ id: plan.id, name: plan.name }))
    : pricingPlans.map((plan) => ({ id: plan.id, name: plan.name }));
  const rows = catalog
    ? cardLimitMetrics.map(([metric, label]) => ({
        label,
        values: Object.fromEntries(
          catalog.plans.map((plan) => [
            plan.id,
            limitValue(plan.limits[metric]),
          ]),
        ) as Record<string, string>,
      }))
    : pricingRows;
  return (
    <>
      <IndexedPageHeader
        title="Fiyatlar"
        description="Kart olmadan kurun ve test edin. Yayına hazır olduğunuzda ajan, kanal ve aylık konuşma sayısına göre teklif veririz."
      />

      <IndexedPageLayout items={toc}>
        <IndexedPageSection id="planlar" first>
          <IndexedPageIntro
            id="planlar"
            title="Size uyan yerden başlayın"
            description="Asistanınızın ne için olduğunu seçin: Genel, E-ticaret veya Konaklama. Tek bir ajanla ücretsiz deneyin; ihtiyacınız büyüdüğünde planı birlikte genişletin."
          />
          <div className="mt-10">
            <PlanCatalog
              initialLine="universal"
              selectableLine
              level={3}
              catalog={catalog}
            />
          </div>
          <p className="text-body mt-10 max-w-2xl text-[0.9375rem] leading-relaxed">
            Cael erken erişimde ve bazı plan özellikleri hâlâ geliştiriliyor.
            Bugün nelerin kullanılabildiğini{" "}
            <Link
              href="/resources/documentation"
              className="text-ink font-medium underline underline-offset-2"
            >
              dokümantasyon
            </Link>{" "}
            listeler.
          </p>
        </IndexedPageSection>

        <IndexedPageSection id="karsilastirma">
          <IndexedPageIntro
            id="karsilastirma"
            title="Planları yan yana görün"
            description="Her planda neyin dahil olduğunu tek tabloda karşılaştırın."
          />

          <div className="mt-10 hidden md:block">
            <table className="w-full text-left">
              <caption className="sr-only">
                Her planın içeriği:{" "}
                {columns.map((plan) => plan.name).join(", ")}
              </caption>
              <thead>
                <tr className="border-b-2 border-[#141517]">
                  <td className="w-[34%] py-5" />
                  {columns.map((plan) => (
                    <th
                      key={plan.id}
                      scope="col"
                      className="px-5 py-5 text-xl font-medium tracking-[-0.02em]"
                    >
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d5d7db]">
                {rows.map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className="py-5 pr-5 font-medium">
                      {row.label}
                    </th>
                    {columns.map((plan) => (
                      <td key={plan.id} className="px-5 py-5">
                        <CellValue
                          value={row.values[plan.id] ?? NOT_INCLUDED}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 space-y-8 md:hidden">
            {rows.map((row) => {
              const headingId = `pricing-${row.label
                .toLocaleLowerCase("tr-TR")
                .replaceAll(" ", "-")}`;
              return (
                <section
                  key={row.label}
                  aria-labelledby={headingId}
                  className="border-t-2 border-[#141517] pt-4"
                >
                  <h3 id={headingId} className="text-lg font-medium">
                    {row.label}
                  </h3>
                  <dl className="mt-2 divide-y divide-[#d5d7db]">
                    {columns.map((plan) => (
                      <div
                        key={plan.id}
                        className="flex items-center justify-between gap-4 py-3"
                      >
                        <dt className="text-body">{plan.name}</dt>
                        <dd className="text-right text-sm">
                          <CellValue
                            value={row.values[plan.id] ?? NOT_INCLUDED}
                          />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              );
            })}
          </div>
        </IndexedPageSection>

        <IndexedPageSection id="sorular">
          <IndexedPageIntro
            id="sorular"
            title="Fiyatlandırma hakkında"
            description="Tekliflerin, kullanımın ve plan limitlerinin nasıl işlediğine dair kısa yanıtlar."
          />
          <dl className="mt-10 border-t border-[#e4e5e8]">
            {pricingFaq.map((item) => (
              <div
                key={item.id}
                className="grid gap-3 border-b border-[#e4e5e8] py-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-10"
              >
                <dt className="font-medium">{item.question}</dt>
                <dd className="text-body leading-relaxed">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </IndexedPageSection>
      </IndexedPageLayout>
    </>
  );
}
