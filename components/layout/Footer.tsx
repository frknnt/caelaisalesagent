import { ArrowUpRight, Mail } from "lucide-react";
import Link from "next/link";

import { LogoMark } from "@/components/brand/Logo";
import { footerGroups } from "@/data/footer";
import { routes } from "@/data/navigation";

/** Ways to reach the team. Only pages that exist; no invented addresses. */
const reach = [
  {
    label: "Satış",
    text: "Demo planlayın, ekibinize uygun kurulumu konuşalım.",
    href: routes.bookDemo,
  },
  {
    label: "Destek",
    text: "Kurulum ve kullanım soruları için destek merkezi.",
    href: "/support",
  },
  {
    label: "İletişim",
    text: "Her konuda bize yazın; ilgili ekibe iletilir.",
    href: "/contact",
  },
  {
    label: "Güvenlik",
    text: "Verinin nasıl ayrı tutulduğu ve korunduğu.",
    href: "/security",
  },
];

const accountLinks = [
  { label: "Demo planla", href: routes.startFree },
  { label: "Giriş yap", href: routes.signIn },
  { label: "Fiyatlar", href: "/pricing" },
  { label: "Dokümantasyon", href: routes.documentation },
];

export function Footer() {
  return (
    <footer className="bg-white">
      <div className="mx-auto w-full max-w-[70rem] px-5 sm:px-8">
        <div className="grid gap-12 border-t border-[#ececee] pt-14 pb-12 lg:grid-cols-[1fr_1fr] lg:gap-20">
          <div>
            <Link
              href="/"
              aria-label="Cael AI Sales Agent, ana sayfa"
              className="inline-flex min-h-11 items-center gap-2.5"
            >
              <LogoMark className="size-8" />
              <span className="text-[1.0625rem] font-semibold">Cael</span>
            </Link>
            <p className="mt-4 max-w-[18ch] text-[clamp(1.5rem,1.25rem+0.8vw,1.875rem)] leading-[1.15] font-medium tracking-[-0.025em]">
              Satış akışınızı yapay zekâyla sadeleştirin
            </p>
            <Link
              href={routes.startFree}
              className="group mt-6 flex max-w-[24rem] items-center gap-3 rounded-full bg-white p-1.5 pl-2 ring-1 ring-[#e4e5e8] transition-shadow hover:shadow-[0_10px_24px_-16px_rgb(16_18_20/0.45)]"
            >
              <span className="grid size-8 place-items-center rounded-full bg-[#f4f4f5]">
                <Mail className="size-4" aria-hidden="true" />
              </span>
              <span className="text-[0.875rem] text-[#5d6168]">
                Satış temsilcinizi birlikte kuralım
              </span>
              <span className="ml-auto inline-flex min-h-9 items-center rounded-full bg-[#14161a] px-4 text-[0.8125rem] font-medium text-white transition-colors group-hover:bg-[#2a2d33]">
                Demo planla
              </span>
            </Link>
            <p className="mt-3 text-[0.75rem] text-[#8a8e95]">
              Hesabınızı Cael ekibi açar. Verilerinizi nasıl işlediğimiz{" "}
              <Link
                href="/privacy"
                className="underline underline-offset-2 hover:text-[#14161a]"
              >
                gizlilik sayfasında
              </Link>
              .
            </p>
          </div>

          <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {reach.map((item) => (
              <li key={item.label}>
                <Link href={item.href} className="group block">
                  <p className="flex items-center gap-1 text-[0.875rem] font-semibold">
                    {item.label}
                    <ArrowUpRight
                      className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </p>
                  <p className="mt-1.5 max-w-[16rem] text-[0.8125rem] leading-snug text-[#6b6f76]">
                    {item.text}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-2 gap-10 border-t border-[#ececee] py-12 sm:grid-cols-4">
          {[...footerGroups, { title: "Hesap", links: accountLinks }].map(
            (group) => (
              <nav key={group.title} aria-label={group.title}>
                <h2 className="text-[0.875rem] font-semibold">{group.title}</h2>
                <ul className="mt-3">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="inline-flex min-h-9 items-center text-[0.8125rem] text-[#6b6f76] transition-colors hover:text-[#14161a]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ),
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-[#ececee] py-6 text-[0.75rem] text-[#8a8e95] sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Cael AI Sales Agent. Tüm hakları saklıdır.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/privacy" className="hover:text-[#14161a]">
              Gizlilik
            </Link>
            <Link href="/security" className="hover:text-[#14161a]">
              Güvenlik
            </Link>
            <span>Ürün görselleri örnek veri kullanır.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
