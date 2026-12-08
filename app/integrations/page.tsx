import { Database, Plug, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { IntegrationDirectory } from "@/components/content/IntegrationDirectory";
import {
  IndexedPageHeader,
  IndexedPageIntro,
  IndexedPageLayout,
  IndexedPageSection,
} from "@/components/layout/IndexedPage";
import { ChevronLink } from "@/components/spartan/Spartan";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Entegrasyonlar",
  description:
    "Cael için CRM, mesajlaşma, e-posta, takvim, e-ticaret ve destek bağlantıları ve her birinin güncel durumu.",
  path: "/integrations",
});

interface SyncRule {
  icon: LucideIcon;
  title: string;
  description: string;
}

const toc = [
  { id: "dizin", nav: "Entegrasyon dizini" },
  { id: "kurallar", nav: "Bağlantı kuralları" },
  { id: "talep", nav: "Entegrasyon iste" },
];

const syncRules: SyncRule[] = [
  {
    icon: Database,
    title: "Kaynak sizin sistemlerinizdir",
    description:
      "Fiyat, uygunluk ve fırsat aşamaları bağlı araçtan okunur. Araç yanıt vermezse ajan bunu söyler ve bir insanı dahil eder.",
  },
  {
    icon: ShieldCheck,
    title: "Erişim dar tutulur",
    description:
      "Bir bağlantı tek bir çalışma alanına aittir ve kimlik bilgileri sunucuda kalır. Bir müşterinin verisi asla diğerine görünmez.",
  },
  {
    icon: Plug,
    title: "Hatalar görünür",
    description:
      "Bir senkron başarısız olursa kayıt bunu gösterir ve güncelleme yeniden denenir. Gerçekten kaydedilmeden hiçbir şey kaydedildi sayılmaz.",
  },
];

export default function IntegrationsPage() {
  return (
    <>
      <IndexedPageHeader
        title="Entegrasyonlar"
        description="Cael’i zaten kullandığınız araçlara bağlayın. Her bağlantının güncel durumunu görün ve kurulumu gerçekte kullanılabilir olana göre planlayın."
      />

      <IndexedPageLayout items={toc}>
        <IndexedPageSection id="dizin" first>
          <IndexedPageIntro
            id="dizin"
            title="Bağlantıları durumlarıyla görün"
            description="CRM, mesajlaşma, e-posta, takvim, e-ticaret ve destek araçlarını kategoriye göre filtreleyin."
          />
          <div className="mt-10">
            <IntegrationDirectory />
          </div>
          <p className="text-body mt-8 text-[0.9375rem] leading-relaxed">
            Ürün adları sahiplerine aittir. Burada listelenmeleri bir ortaklık
            ya da onay anlamına gelmez.
          </p>
        </IndexedPageSection>

        <IndexedPageSection id="kurallar">
          <IndexedPageIntro
            id="kurallar"
            title="Her bağlantı aynı sınırlarla çalışır"
            description="Araç değişse de doğruluk, tenant izolasyonu ve hata davranışı değişmez."
          />
          <dl className="mt-10 grid gap-x-10 border-t border-[#e4e5e8] md:grid-cols-2 xl:grid-cols-3">
            {syncRules.map(({ icon: Icon, title, description }) => (
              <div key={title} className="border-b border-[#e4e5e8] py-6">
                <dt className="flex items-center gap-3 font-medium">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#141517] text-white">
                    <Icon
                      className="size-4"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                  </span>
                  {title}
                </dt>
                <dd className="text-body mt-3 text-[0.9375rem] leading-relaxed">
                  {description}
                </dd>
              </div>
            ))}
          </dl>
        </IndexedPageSection>

        <IndexedPageSection id="talep">
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)] xl:items-end xl:gap-14">
            <IndexedPageIntro
              id="talep"
              title="Listede olmayan bir araç mı lazım?"
              description="Satış sürecinizde ne işe yaradığını anlatın. Sıradaki bağlantıyı gerçek kullanım talepleri belirler."
            />
            <div className="xl:flex xl:justify-end">
              <ChevronLink href="/contact?topic=integration">
                Entegrasyon iste
              </ChevronLink>
            </div>
          </div>
        </IndexedPageSection>
      </IndexedPageLayout>
    </>
  );
}
