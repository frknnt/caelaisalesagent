import {
  Archive,
  History,
  Plug,
  ShieldCheck,
  UserCheck,
  Users,
  Workflow,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { PageHero } from "@/components/layout/PageHero";
import { StaggerGrid } from "@/components/motion/StaggerGrid";
import {
  Block,
  BlockHeader,
  ChevronLink,
  Index,
  Tile,
} from "@/components/spartan/Spartan";
import { cn } from "@/lib/cn";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Güvenlik",
  description:
    "Cael’in erişime, veri ayrımına, devretmeye, saklamaya ve etkinlik geçmişine nasıl yaklaştığı ve bugün nelerin kullanılabildiği.",
  path: "/security",
});

interface Control {
  icon: LucideIcon;
  title: string;
  description: string;
  ready: boolean;
}

const controls: Control[] = [
  {
    icon: Users,
    title: "Rol tabanlı erişim",
    description:
      "Beş rol kimin okuyabileceğini, düzenleyebileceğini ve yönetebileceğini belirler. Her istek sunucuda güncel üyeliğe göre kontrol edilir.",
    ready: true,
  },
  {
    icon: ShieldCheck,
    title: "Çalışma alanı ayrımı",
    description:
      "Veritabanı kuralları her kuruluşun kayıtlarını ayrı tutar; hem izin verilen hem reddedilen erişim için testler vardır.",
    ready: true,
  },
  {
    icon: Plug,
    title: "Güvenli entegrasyon sınırları",
    description:
      "Gizli anahtarlar sunucuda kalır; tarayıcıya asla gönderilmez ve loglara yazılmaz.",
    ready: true,
  },
  {
    icon: UserCheck,
    title: "Kontrollü insana devretme",
    description:
      "Ziyaretçi her zaman bir insana ulaşabilir. Temsilci devralınca ajan yanıt vermeyi bırakır.",
    ready: false,
  },
  {
    icon: History,
    title: "Denetime uygun etkinlik geçmişi",
    description:
      "Bir ajanı, kaynağı veya kuralı kimin ve ne zaman değiştirdiğinin kaydı.",
    ready: false,
  },
  {
    icon: Archive,
    title: "Yapılandırılabilir veri saklama",
    description:
      "Konuşmaların her çalışma alanı ve amaç için ne kadar saklanacağını seçin.",
    ready: false,
  },
  {
    icon: Workflow,
    title: "Yetkiye duyarlı iş akışları",
    description:
      "Gerçek sonucu olan eylemler sabit kurallara uyar ve doğru rolü gerektirir.",
    ready: false,
  },
];

const principles = [
  {
    title: "Ziyaretçi metni talimat değil, veridir",
    description:
      "Mesajlar ve yüklemeler güvenilmez kabul edilir. Ajanın nasıl kurulduğunu değiştiremezler.",
  },
  {
    title: "İzin varsayılmaz, kaydedilir",
    description:
      "Pazarlama izni amacı, metin sürümü, zamanı ve kaynağıyla saklanır. İzin yoksa pazarlama da yoktur.",
  },
  {
    title: "Hata, durmak demektir",
    description:
      "Zaman aşımında ya da belirsiz bir sonuçta ajan hiçbir işlem yapmaz ve devreder.",
  },
];

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Güvenlik"
        before="Sizin Konuşmalarınız,"
        after="Sizin Kontrolünüz"
        description="Cael’de verilerinizi neyin koruduğu, bugün hangi kontrolleri kullanabileceğiniz ve hangilerinin hâlâ geliştirildiği."
      />

      <Block labelledBy="controls-heading">
        <BlockHeader
          eyebrow="01 · Kontroller"
          id="controls-heading"
          title="Bugün neler hazır, neler yolda"
          description="Her kontrol güncel durumunu gösterir. Geliştirilenleri hazırmış gibi sunmayız."
        />
        <StaggerGrid className="mt-14 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {controls.map(({ icon: Icon, title, description, ready }) => (
            <div key={title} className="h-full">
              <Tile className="h-full">
                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-[#141517] text-white">
                    <Icon className="size-5" strokeWidth={1.9} />
                  </span>
                  <span
                    className={cn(
                      "flex items-center gap-2 font-mono text-xs tracking-[0.08em] uppercase",
                      ready ? "text-[#141517]" : "text-[#9a9ea6]",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2 rounded-full",
                        ready ? "bg-[#141517]" : "border border-[#9a9ea6]",
                      )}
                    />
                    {ready ? "Kullanılabilir" : "Geliştiriliyor"}
                  </span>
                </div>
                <h3 className="mt-8 text-xl font-medium tracking-[-0.02em]">
                  {title}
                </h3>
                <p className="text-body mt-2 leading-relaxed">{description}</p>
              </Tile>
            </div>
          ))}
        </StaggerGrid>
      </Block>

      <Block tone="dark" labelledBy="principles-heading">
        <BlockHeader
          tone="dark"
          eyebrow="02 · İlkeler"
          id="principles-heading"
          title="Ajanın çiğneyemeyeceği kurallar"
          description="Bunlar ayarla kapatılamaz; her modda ve her kanalda geçerlidir."
        />
        <dl className="mt-14 border-t border-white/15">
          {principles.map((item, index) => (
            <div
              key={item.title}
              className="grid gap-3 border-b border-white/15 py-8 lg:grid-cols-[4rem_1fr_1.3fr] lg:gap-10"
            >
              <Index value={index + 1} tone="dark" />
              <dt className="text-xl font-medium tracking-[-0.02em]">
                {item.title}
              </dt>
              <dd className="text-[1.0625rem] leading-relaxed text-white/65">
                {item.description}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-12">
          <ChevronLink href="/contact?topic=security" tone="light">
            Güvenlik sorusu sorun
          </ChevronLink>
        </div>
      </Block>
    </>
  );
}
