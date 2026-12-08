import type { FooterGroup } from "@/types/site";

export const footerDescription =
  "Cael AI Sales Agent, ekiplerin daha fazla fırsatı karşılamasına, nitelendirmesine ve satışa dönüştürmesine yardımcı olan akıllı satış otomasyonudur.";

export const footerGroups: FooterGroup[] = [
  {
    title: "Ürün",
    links: [
      { label: "Özellikler", href: "/features" },
      { label: "Fiyatlar", href: "/pricing" },
      { label: "Entegrasyonlar", href: "/integrations" },
      { label: "Güvenlik", href: "/security" },
    ],
  },
  {
    title: "Kaynaklar",
    links: [
      { label: "Dokümantasyon", href: "/resources/documentation" },
      { label: "Blog", href: "/blog" },
      { label: "Müşteri hikâyeleri", href: "/customer-stories" },
      { label: "Destek", href: "/support" },
    ],
  },
  {
    title: "Şirket",
    links: [
      { label: "Hakkımızda", href: "/about" },
      { label: "İletişim", href: "/contact" },
      { label: "Kariyer", href: "/careers" },
      { label: "Gizlilik", href: "/privacy" },
    ],
  },
];
