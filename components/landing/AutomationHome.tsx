import { Check, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import {
  AnalyticsVisual,
  ChannelTiles,
  InsightVisual,
  LaunchVisual,
  PeopleCloud,
  ScheduleVisual,
  SignupVisual,
  SourcesTile,
  SourceVisual,
  TeamVisual,
  WorkflowVisual,
} from "@/components/landing/automation/Visuals";
import {
  PrinciplesCarousel,
  type Principle,
} from "@/components/landing/automation/PrinciplesCarousel";
import { heroCopy, homeStats, systemCopy } from "@/data/home-tr";
import { routes } from "@/data/navigation";
import { pricingPlans } from "@/data/pricing";
import { cn } from "@/lib/cn";

const container = "mx-auto w-full max-w-[70rem] px-5 sm:px-8";

/** Dark pill with a chevron, the page's one button style. */
function PillLink({
  href,
  children,
  tone = "dark",
}: {
  href: string;
  children: ReactNode;
  tone?: "dark" | "light";
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex min-h-11 items-center gap-2 rounded-full py-1.5 pr-4 pl-5 text-[0.9375rem] font-medium transition-colors",
        tone === "dark"
          ? "bg-[#14161a] text-white hover:bg-[#2a2d33]"
          : "bg-white text-[#14161a] ring-1 ring-black/[0.08] hover:bg-[#f4f4f5]",
      )}
    >
      {children}
      <ChevronRight
        className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

function SplitHeading({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <h2 className="max-w-[16ch] text-[clamp(1.75rem,1.3rem+1.5vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em]">
        {title}
      </h2>
      <p className="max-w-[24rem] text-[0.9375rem] leading-relaxed text-[#5d6168]">
        {text}
      </p>
    </div>
  );
}

function CenterHeading({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto max-w-[34rem] text-center">
      <h2 className="text-[clamp(1.75rem,1.3rem+1.5vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em]">
        {title}
      </h2>
      <p className="mt-3 text-[0.9375rem] leading-relaxed text-[#5d6168]">
        {text}
      </p>
    </div>
  );
}

/* Hero ----------------------------------------------------------------- */

function Hero() {
  const tile = "relative overflow-hidden rounded-[1.25rem] p-5";
  return (
    <section
      aria-labelledby="hero-title"
      className="relative -mt-[4.75rem] overflow-hidden bg-[#f3f3f4] pt-[8.5rem] pb-16 sm:-mt-20 sm:pt-[10rem] lg:pb-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 [background-image:linear-gradient(#e6e6e8_1px,transparent_1px),linear-gradient(90deg,#e6e6e8_1px,transparent_1px)] [background-size:88px_88px] [mask-image:linear-gradient(to_bottom,transparent,black_30%,black_70%,transparent)]"
      />
      <div className={cn(container, "relative text-center")}>
        <h1
          id="hero-title"
          className="mx-auto max-w-[22ch] animate-[rise_1s_var(--ease-out-soft)_0.1s_both] text-[clamp(2.25rem,1.3rem+3vw,3.75rem)] leading-[1.08] font-medium tracking-[-0.035em] text-balance text-[#14161a]"
        >
          Satış konuşmalarını saatler içinde otomatikleştirin
        </h1>
        <p className="mx-auto mt-5 max-w-[38rem] animate-[rise_1s_var(--ease-out-soft)_0.2s_both] text-[0.9375rem] leading-relaxed text-[#5d6168] sm:text-base">
          {heroCopy.description}
        </p>
        <div className="mt-7 flex animate-[rise_1s_var(--ease-out-soft)_0.3s_both] flex-wrap justify-center gap-3">
          <PillLink href={routes.startFree}>{heroCopy.primary}</PillLink>
          <PillLink href={routes.bookDemo} tone="light">
            {heroCopy.secondary}
          </PillLink>
        </div>

        <div className="mt-12 grid animate-[rise_1s_var(--ease-out-soft)_0.4s_both] gap-3 text-left sm:grid-cols-2 lg:mt-14 lg:grid-cols-4 lg:grid-rows-[13.5rem_14.5rem]">
          <article
            className={cn(
              tile,
              "flex flex-col justify-between bg-[#fafafa] ring-1 ring-black/[0.04]",
            )}
          >
            <ChannelTiles />
            <div>
              <h2 className="text-[1.0625rem] font-medium">
                Her kanalda tek ajan
              </h2>
              <p className="mt-1 text-[0.8125rem] leading-snug text-[#6b6f76]">
                Web, mesaj ve e-postada aynı bağlamla konuşur.
              </p>
            </div>
          </article>

          <article className="relative min-h-[22rem] overflow-hidden rounded-[1.25rem] bg-[#0d0e10] sm:row-span-2 lg:col-start-2 lg:row-start-1 lg:min-h-0">
            <Image
              src="/images/cael-ai-agent-hero.png"
              alt="Cael yapay zekâ satış ajanını temsil eden görsel"
              fill
              priority
              sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 18rem"
              className="object-cover"
            />
          </article>

          <article
            className={cn(
              tile,
              "flex flex-col justify-between bg-[#cdeb94] lg:col-start-3 lg:row-start-1",
            )}
          >
            <p className="text-[3.5rem] leading-none font-light tracking-[-0.05em]">
              3 adım
            </p>
            <p className="max-w-[16rem] text-[0.8125rem] leading-snug text-[#2f3a1e]">
              Kaydolun, bilgilerinizi ekleyin ve yayınlayın; kurulum bu kadar.
            </p>
          </article>

          <article
            className={cn(
              tile,
              "min-h-[13.5rem] bg-[#060607] lg:col-start-4 lg:row-start-1 lg:min-h-0",
            )}
          >
            <SourcesTile />
            <span className="sr-only">Onaylı bilgi kaynakları</span>
          </article>

          <article
            className={cn(
              tile,
              "flex flex-col justify-between bg-[#fafafa] ring-1 ring-black/[0.04] lg:col-start-1 lg:row-start-2",
            )}
          >
            <p className="text-[3.5rem] leading-none font-light tracking-[-0.05em]">
              1 tık
            </p>
            <p className="text-[0.8125rem] leading-snug text-[#6b6f76]">
              Temsilciniz devraldığı anda ajan susar; kontrol her zaman
              ekibinizde.
            </p>
          </article>

          <article
            className={cn(
              tile,
              "flex min-h-[14.5rem] items-center bg-[linear-gradient(110deg,#d7e6fb_0%,#e9e3f5_48%,#f8dccd_100%)] sm:col-span-2 lg:col-start-3 lg:row-start-2 lg:min-h-0",
            )}
          >
            <PeopleCloud />
            <h2 className="relative max-w-[15ch] text-[1.375rem] leading-[1.2] font-medium tracking-[-0.02em]">
              Doğru anda insana devreden satış deneyimi
            </h2>
          </article>
        </div>
      </div>
    </section>
  );
}

/* Stats ---------------------------------------------------------------- */

function Stats() {
  return (
    <section aria-label="Cael’in kuralları" className="py-14 sm:py-16">
      <div className={cn(container, "grid sm:grid-cols-3")}>
        {homeStats.slice(0, 3).map((stat) => {
          const percent = stat.prefix === "%";
          const big = percent
            ? `${stat.value}`
            : `${stat.prefix ?? ""}${stat.value}${stat.suffix ?? ""}`;
          return (
            <div
              key={stat.id}
              className="flex flex-col items-center border-[#e6e7ea] px-6 py-6 text-center not-last:border-b sm:not-last:border-r sm:not-last:border-b-0"
            >
              <p className="text-[clamp(4rem,2.6rem+4vw,6.5rem)] leading-none font-light tracking-[-0.06em]">
                {big}
                {percent ? (
                  <sup className="ml-1 align-super text-[0.3em] font-normal tracking-normal">
                    %
                  </sup>
                ) : null}
              </p>
              <p className="mt-4 max-w-[16rem] text-[0.8125rem] leading-snug text-[#5d6168]">
                {stat.text}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* Features ------------------------------------------------------------- */

function FeatureCard({
  visual,
  title,
  text,
  className,
  tall = false,
}: {
  visual: ReactNode;
  title: string;
  text: string;
  className?: string;
  tall?: boolean;
}) {
  return (
    <article
      className={cn(
        "flex flex-col rounded-[1.25rem] bg-white p-2.5 ring-1 ring-black/[0.06]",
        className,
      )}
    >
      <div className={tall ? "h-[17rem]" : "h-[15rem]"}>{visual}</div>
      <div className="px-2.5 pt-4 pb-2">
        <h3 className="text-[1.0625rem] font-medium">{title}</h3>
        <p className="mt-1 text-[0.875rem] leading-snug text-[#6b6f76]">
          {text}
        </p>
      </div>
    </article>
  );
}

function Features() {
  return (
    <section className="py-16 sm:py-24">
      <div className={container}>
        <SplitHeading
          title="Satış ekibinizi hızlandıran özellikler"
          text="Cael her konuşmayı aynı güvenli kurallarla ele alır; ekibinize karar vermek için temiz bir bağlam bırakır."
        />
        <div className="mt-10 grid gap-3 md:grid-cols-6">
          <FeatureCard
            tall
            className="md:col-span-3"
            visual={<WorkflowVisual />}
            title="Akıllı satış otomasyonu"
            text="İlk temas ve nitelendirme işlerini kurallarla otomatikleştirin."
          />
          <FeatureCard
            tall
            className="md:col-span-3"
            visual={<AnalyticsVisual />}
            title="Gerçek zamanlı analitik"
            text="Konuşma eğilimlerini ve müşterilerin ne sorduğunu tek ekrandan izleyin."
          />
          <FeatureCard
            className="md:col-span-2"
            visual={<TeamVisual />}
            title="Ekip iş birliği"
            text="Konuşmayı bağlamıyla birlikte doğru temsilciye aktarın."
          />
          <FeatureCard
            className="md:col-span-2"
            visual={<ScheduleVisual />}
            title="Görüşme yönetimi"
            text="Uygunluk takviminizden okunur, görüşme tek adımda kaydedilir."
          />
          <FeatureCard
            className="md:col-span-2"
            visual={<InsightVisual />}
            title="Yapay zekâ içgörüleri"
            text="Nitelikli lead eğilimini haftalık olarak görün."
          />
        </div>
        <p className="mt-4 text-center text-[0.75rem] text-[#8a8e95]">
          Görsellerdeki isim ve sayılar örnektir.
        </p>
      </div>
    </section>
  );
}

/* Steps ---------------------------------------------------------------- */

const steps = [
  {
    visual: <SignupVisual />,
    title: "Kaydolun ve kurun",
    text: "Hesabınızı açın, web sitenizi ve ekibinizi birkaç dakikada tanımlayın.",
  },
  {
    visual: <SourceVisual />,
    title: "Bilgilerinizi ekleyin",
    text: "Sayfa ve belgelerinizi ekleyin; ajan yalnızca onayladığınız kaynaklarla yanıt verir.",
  },
  {
    visual: <LaunchVisual />,
    title: "Yayınlayın ve izleyin",
    text: "Önizlemede test edin, hazır olduğunuzda yayınlayın ve konuşmaları takip edin.",
  },
];

function Steps() {
  return (
    <section className="py-16 sm:py-24">
      <div className={container}>
        <CenterHeading
          title="3 basit adımda başlayın"
          text="Ajanınızı yayınlamadan önce kendi içeriğiniz ve kurallarınızla deneyin."
        />
        <ol className="mt-10 grid gap-3 md:grid-cols-3">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="flex flex-col rounded-[1.25rem] bg-white p-2.5 ring-1 ring-black/[0.06]"
            >
              <div className="grid h-[17rem] place-items-center rounded-[1rem] bg-[#f4f4f5] p-5">
                {step.visual}
              </div>
              <div className="px-2.5 pt-4 pb-2">
                <span className="inline-flex rounded-full bg-[#14161a] px-2.5 py-0.5 text-[0.6875rem] font-medium text-white">
                  Adım {index + 1}
                </span>
                <h3 className="mt-3 text-[1.0625rem] font-medium">
                  {step.title}
                </h3>
                <p className="mt-1 text-[0.875rem] leading-snug text-[#6b6f76]">
                  {step.text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* Pricing -------------------------------------------------------------- */

function Pricing() {
  return (
    <section className="py-16 sm:py-24">
      <div className={container}>
        <CenterHeading
          title="Basit ve şeffaf fiyatlandırma"
          text="Önce ücretsiz kurun ve test edin; yayın kapsamını ekibinizle birlikte belirleyin."
        />
        <div className="mt-10 grid gap-3 lg:grid-cols-3">
          {pricingPlans.map((plan) => {
            const featured = plan.id === "team";
            return (
              <article
                key={plan.id}
                className={cn(
                  "relative flex flex-col overflow-hidden rounded-[1.25rem] p-6",
                  featured
                    ? "bg-[#111214] text-white"
                    : "bg-white ring-1 ring-black/[0.08]",
                )}
              >
                {featured ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(closest-side,rgb(205_235_148/0.55),transparent)] blur-xl"
                  />
                ) : null}
                <h3 className="relative text-[1.0625rem] font-medium">
                  {plan.name}
                </h3>
                <p
                  className={cn(
                    "relative text-[0.8125rem]",
                    featured ? "text-white/60" : "text-[#6b6f76]",
                  )}
                >
                  {plan.audience}
                </p>
                <p className="relative mt-6 text-[2rem] leading-none font-semibold tracking-[-0.03em]">
                  {plan.price}
                </p>
                <p
                  className={cn(
                    "relative mt-1.5 text-[0.8125rem]",
                    featured ? "text-white/60" : "text-[#6b6f76]",
                  )}
                >
                  {plan.priceNote}
                </p>
                <Link
                  href={plan.cta.href}
                  className={cn(
                    "relative mt-6 inline-flex min-h-11 items-center justify-center rounded-full text-[0.875rem] font-medium transition-colors",
                    featured
                      ? "bg-[#cdeb94] text-[#14161a] hover:bg-[#bfe07f]"
                      : "bg-[#14161a] text-white hover:bg-[#2a2d33]",
                  )}
                >
                  {plan.cta.label}
                </Link>
                <ul className="relative mt-6 space-y-3">
                  {plan.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2.5 text-[0.875rem]"
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full",
                          featured
                            ? "bg-white text-[#14161a]"
                            : "bg-[#14161a] text-white",
                        )}
                      >
                        <Check
                          className="size-2.5"
                          strokeWidth={3}
                          aria-hidden="true"
                        />
                      </span>
                      <span
                        className={
                          featured ? "text-white/80" : "text-[#3d4148]"
                        }
                      >
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        <div className="relative mt-4 flex flex-col items-start justify-between gap-5 overflow-hidden rounded-[1.25rem] bg-[#111214] px-6 py-6 text-white sm:flex-row sm:items-center sm:px-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-[22%] hidden grid-cols-4 sm:grid"
          >
            {[1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1].map((on, index) => (
              <span
                key={index}
                className={cn("size-6", on ? "bg-white/[0.08]" : "")}
              />
            ))}
          </div>
          <div className="relative">
            <h3 className="text-[1.25rem] font-medium">
              Size özel bir kurulum mu gerekiyor?
            </h3>
            <p className="mt-1 text-[0.875rem] text-white/60">
              Ekibinizin yapısına ve kanallarınıza göre birlikte planlayalım.
            </p>
          </div>
          <Link
            href="/contact?topic=sales"
            className="relative inline-flex min-h-11 shrink-0 items-center rounded-full bg-white px-5 text-[0.875rem] font-medium text-[#14161a] transition-colors hover:bg-[#ececee]"
          >
            Bize ulaşın
          </Link>
        </div>
      </div>
    </section>
  );
}

/* Principles, in the shape of a review row ------------------------------ */

const principles: Principle[] = [
  {
    title: "Ayrı tutulan veriler",
    label: "Veri güvenliği",
    text: "Her müşterinin verisi ayrı tutulur; bir hesabın bilgisi diğerine asla karışmaz.",
  },
  {
    title: "Her an insana devir",
    label: "Kontrol",
    text: "Temsilci devraldığında ajan susar; insana devretme yolu her an açıktır.",
  },
  {
    title: "Yapay zekâ olduğunu söyler",
    label: "Şeffaflık",
    text: "Ajan ilk mesajda bir yapay zekâ olduğunu açıklar; kendini insan gibi göstermez.",
  },
  {
    title: "Yetkili sistemden bilgi",
    label: "Doğruluk",
    text: "Fiyat, stok ve randevu uygunluğu yalnızca yetkili sistemden okunur; model bunları uydurmaz.",
  },
  {
    title: "Mevcut akışınıza uyar",
    label: "Entegrasyon",
    text: "CRM, takvim ve webhook bağlantılarıyla mevcut satış akışınıza oturur.",
  },
  {
    title: "İzinsiz pazarlama yok",
    label: "Onay",
    text: "Ziyaretçi izin vermeden pazarlama mesajı gönderilmez; izin metni ve zamanı kayıt altına alınır.",
  },
];

function Principles() {
  return (
    <section className="py-16 sm:py-24">
      <div className={container}>
        <SplitHeading
          title="Ekipler Cael’e neden güveniyor"
          text={systemCopy.description}
        />
        <div className="mt-10">
          <PrinciplesCarousel items={principles} />
        </div>
      </div>
    </section>
  );
}

/* Closing call to action ------------------------------------------------ */

function Closing() {
  const filled = new Set([2, 9, 14, 19, 25, 30, 36, 41]);
  return (
    <section className="pt-4 pb-16 sm:pb-24">
      <div className={container}>
        <div className="relative overflow-hidden rounded-[1.5rem] bg-[#f6f6f7] px-6 pt-16 pb-40 text-center sm:pt-24 sm:pb-52">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 grid grid-cols-8 sm:grid-cols-12 [mask-image:linear-gradient(to_top,black_40%,transparent)]"
          >
            {Array.from({ length: 48 }, (_, index) => (
              <span
                key={index}
                className={cn(
                  "aspect-square border-t border-l border-[#e8e8ea]",
                  filled.has(index) && "bg-white",
                  index >= 24 && "hidden sm:block",
                )}
              />
            ))}
          </div>
          <div className="relative">
            <h2 className="mx-auto max-w-[24ch] text-[clamp(1.75rem,1.3rem+1.6vw,2.625rem)] leading-[1.12] font-medium tracking-[-0.03em]">
              Satış akışınızı otomatikleştirmeye hazır mısınız?
            </h2>
            <p className="mx-auto mt-3 max-w-[30rem] text-[0.9375rem] leading-relaxed text-[#5d6168]">
              Ajanınızı ücretsiz kurun, kendi bilgilerinizle test edin ve hazır
              olduğunuzda yayınlayın.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <PillLink href={routes.startFree}>Ücretsiz başla</PillLink>
              <PillLink href={routes.bookDemo} tone="light">
                Demo planla
              </PillLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function AutomationHome() {
  return (
    <div data-header-overlay className="overflow-x-clip bg-white">
      <Hero />
      <Stats />
      <Features />
      <Steps />
      <Pricing />
      <Principles />
      <Closing />
    </div>
  );
}
