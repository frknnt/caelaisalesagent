import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { PageContainer } from "@/components/layout/PageContainer";
import { PageHero } from "@/components/layout/PageHero";
import { agentModes } from "@/data/home-content";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Dokümantasyon",
  description:
    "Cael AI Sales Agent için temel kavramlar, ajan modları, roller, davetler, devretme ve güncel durum.",
  path: "/resources/documentation",
});

const contents = [
  { id: "overview", label: "Genel bakış" },
  { id: "concepts", label: "Temel kavramlar" },
  { id: "modes", label: "Ajan modları" },
  { id: "roles", label: "Roller" },
  { id: "invitations", label: "Davetler" },
  { id: "handoff", label: "İnsana devretme" },
  { id: "availability", label: "Kullanılabilirlik" },
];

const concepts = [
  {
    term: "Çalışma alanı",
    description:
      "Cael’deki kuruluşunuz. Üyeler, siteler ve ayarlar tek bir çalışma alanına aittir ve diğerlerinden yalıtılmıştır.",
  },
  {
    term: "Site",
    description:
      "Bir çalışma alanına bağlı web sitesi. Her sitenin kendi alan adları ve ayarları vardır.",
  },
  {
    term: "Onaylı kaynak",
    description:
      "Ekibinizin, ajanın yanıt vermesine izin verdiği sayfa veya belge. Ziyaretçi mesajları ve yüklemeleri asla talimat olarak işlenmez.",
  },
  {
    term: "Lead skoru",
    description:
      "Belirlediğiniz kriterlerden hesaplanan toplam. Kural tabanlıdır; aynı yanıtlar aynı skoru verir.",
  },
];

const roleRows = [
  {
    role: "Sahip",
    content: "Okuma ve yazma",
    members: "Üyeleri ve davetleri yönetme",
    organization: "Güncelleme",
  },
  {
    role: "Yönetici",
    content: "Okuma ve yazma",
    members: "Üyeleri ve davetleri yönetme",
    organization: "Güncelleme",
  },
  {
    role: "Editör",
    content: "Okuma ve yazma",
    members: "Erişim yok",
    organization: "Erişim yok",
  },
  {
    role: "Satış",
    content: "Okuma",
    members: "Erişim yok",
    organization: "Erişim yok",
  },
  {
    role: "Görüntüleyici",
    content: "Okuma",
    members: "Erişim yok",
    organization: "Erişim yok",
  },
];

const availability = [
  { label: "Giriş ve sunucuda kontrol edilen beş rol", ready: true },
  { label: "Çalışma alanı ve davet ekranları", ready: false },
  { label: "Çalışma alanı veri yalıtımı", ready: true },
  { label: "Yapay zekâ ajanı ve web sitesi widget’ı", ready: false },
  { label: "Gelen kutusu ve canlı devretme", ready: false },
  { label: "CRM, takvim ve mesajlaşma bağlantıları", ready: false },
];

export default function DocumentationPage() {
  return (
    <>
      <PageHero
        eyebrow="Kaynaklar · Dokümantasyon"
        before="Dokümantasyon"
        description="Cael’in ardındaki fikirler ve kurallar, ve bugün neleri kullanabileceğiniz."
      >
        <Link
          href="/resources"
          className="inline-flex min-h-11 items-center gap-2 font-medium text-[#3c3f46] transition-colors hover:text-[#141517]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Tüm kaynaklar
        </Link>
      </PageHero>
      <PageContainer className="pb-16">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
          <nav
            aria-label="Bu sayfada"
            className="h-fit border-t-2 border-[#141517] pt-4 lg:sticky lg:top-28"
          >
            <p className="font-mono text-xs tracking-[0.08em] text-[#7b7f87] uppercase">
              Bu sayfada
            </p>
            <ul className="mt-3">
              {contents.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="flex min-h-11 items-center border-b border-[#e4e5e8] font-medium text-[#3c3f46] transition-colors hover:text-[#141517]"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="max-w-3xl">
            <section id="overview" className="prose-cael">
              <h2 className="mt-0!">Genel bakış</h2>
              <p>
                Cael, web siteniz için ve kanallar açıldıkça mesajlaşma ve
                e-posta için bir yapay zekâ satış ajanıdır. Ziyaretçilere yapay
                zekâ olduğunu söyler, onaylı kaynaklardan yanıt verir,
                kurallarınıza göre nitelendirir ve konuşmaları bir insana
                devreder.
              </p>
              <p>
                Yeni misiniz?{" "}
                <Link
                  href="/resources/launch-your-first-agent"
                  className="text-violet-ink font-medium underline underline-offset-4"
                >
                  İlk ajanınızı yayına alın
                </Link>{" "}
                rehberiyle başlayın.
              </p>
            </section>

            <section id="concepts" className="prose-cael">
              <h2>Temel kavramlar</h2>
              <dl className="divide-line border-line mt-5 divide-y border-y">
                {concepts.map((concept) => (
                  <div
                    key={concept.term}
                    className="grid gap-1 py-5 sm:grid-cols-[11rem_1fr] sm:gap-6"
                  >
                    <dt className="font-semibold">{concept.term}</dt>
                    <dd className="text-[#3b404a]">{concept.description}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section id="modes" className="prose-cael">
              <h2>Ajan modları</h2>
              <p>
                Mod, ajanın görevini ve devretme noktasını belirler. Ortak
                bağlamla birden fazla mod çalıştırabilirsiniz.
              </p>
              <dl className="divide-line border-line mt-5 divide-y border-y">
                {agentModes.map((mode) => (
                  <div
                    key={mode.id}
                    className="grid gap-1 py-5 sm:grid-cols-[11rem_1fr] sm:gap-6"
                  >
                    <dt className="font-semibold">{mode.name}</dt>
                    <dd className="text-[#3b404a]">
                      {mode.summary} Devrettiği an: {mode.handsOver}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <section id="roles" className="prose-cael">
              <h2>Roller</h2>
              <p>
                Erişim her istekte tarayıcının iddiasına göre değil, sunucuda
                güncel üyeliğe göre kontrol edilir.
              </p>
              <div
                className="mt-5 overflow-x-auto border-t-2 border-[#141517]"
                role="region"
                aria-label="Rol yetkileri"
                tabIndex={0}
              >
                <table className="w-full min-w-[36rem] text-left">
                  <thead>
                    <tr>
                      {["Rol", "İçerik", "Üyeler", "Kuruluş"].map((heading) => (
                        <th
                          key={heading}
                          scope="col"
                          className="px-5 py-4 font-semibold"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-line divide-y">
                    {roleRows.map((row) => (
                      <tr key={row.role}>
                        <th scope="row" className="px-5 py-4 font-semibold">
                          {row.role}
                        </th>
                        <td className="px-5 py-4">{row.content}</td>
                        <td className="px-5 py-4">{row.members}</td>
                        <td className="px-5 py-4">{row.organization}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="invitations" className="prose-cael">
              <h2>Davetler</h2>
              <p>
                Sahipler ve yöneticiler ekip arkadaşlarını yönetici, editör,
                satış veya görüntüleyici olarak davet edebilir. Davetin süresi
                yedi gün sonra dolar ve yalnız gönderildiği e-posta adresi için
                geçerlidir. Bekleyen davetler geri alınabilir.
              </p>
            </section>

            <section id="handoff" className="prose-cael">
              <h2>İnsana devretme</h2>
              <p>
                Ziyaretçi istediği an bir insan isteyebilir. Temsilci devralınca
                ajan yanıt vermeyi bırakır. Ajanın bir yanıt için onaylı kaynağı
                yoksa bunu söyler ve bir insan önerir.
              </p>
              <p>
                Tetikleyiciler ve özet formatları için{" "}
                <Link
                  href="/resources/design-a-human-handoff"
                  className="text-violet-ink font-medium underline underline-offset-4"
                >
                  İnsanların güvendiği bir devretme tasarlayın
                </Link>{" "}
                rehberini okuyun.
              </p>
            </section>

            <section id="availability" className="prose-cael">
              <h2>Kullanılabilirlik</h2>
              <p>
                Cael erken erişimde. Bu liste bir şey yayınlandığında
                güncellenir.
              </p>
              <ul className="list-none! pl-0!">
                {availability.map((item) => (
                  <li
                    key={item.label}
                    className="border-line flex flex-wrap items-center justify-between gap-3 border-b py-4"
                  >
                    <span className="text-ink font-medium">{item.label}</span>
                    <span
                      className={
                        item.ready
                          ? "flex items-center gap-2 font-mono text-xs tracking-[0.08em] text-[#141517] uppercase"
                          : "flex items-center gap-2 font-mono text-xs tracking-[0.08em] text-[#9a9ea6] uppercase"
                      }
                    >
                      <span
                        aria-hidden="true"
                        className={
                          item.ready
                            ? "size-2 rounded-full bg-[#141517]"
                            : "size-2 rounded-full border border-[#9a9ea6]"
                        }
                      />
                      {item.ready ? "Kullanılabilir" : "Geliştiriliyor"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </PageContainer>
    </>
  );
}
