import type { PricingPlan, PricingRow } from "@/types/content";

import { routes } from "./navigation";

export const INCLUDED = "Dahil";
export const NOT_INCLUDED = "Dahil değil";

export const pricingPlans: PricingPlan[] = [
  {
    id: "build",
    name: "Build",
    audience: "Tek site, tek ajan",
    price: "Ücretsiz",
    priceNote: "Kredi kartı gerekmez",
    description: "Yayınlamadan önce bir ajan kurun, eğitin ve test edin.",
    features: [
      "Herhangi bir modda tek ajan",
      "Onaylı bilgi kaynakları",
      "Önizleme konuşmaları",
      "İnsana devretme",
    ],
    cta: { label: "Ücretsiz Başla", href: routes.startFree },
  },
  {
    id: "team",
    name: "Team",
    audience: "Tek markalı bir satış ekibi",
    price: "Özel teklif",
    priceNote: "Kanal ve konuşma sayısına göre",
    description:
      "Ortak gelen kutusuyla birden çok kanalda birkaç ajan çalıştırın.",
    features: [
      "Build’deki her şey",
      "Birden çok ajan ve kanal",
      "Rollere sahip ortak gelen kutusu",
      "CRM ve takvim bağlantıları",
      "Nitelendirme kuralları ve yönlendirme",
    ],
    cta: { label: "Teklif İste", href: "/contact?topic=sales" },
  },
  {
    id: "scale",
    name: "Scale",
    audience: "Ajanslar ve çok siteli şirketler",
    price: "Özel teklif",
    priceNote: "Ekibinizle birlikte kapsamlanır",
    description: "Birçok siteyi tek hesap altında ayrı tutun.",
    features: [
      "Team’deki her şey",
      "Müşteri veya site başına ayrı çalışma alanları",
      "Çalışma alanı başına saklama ayarları",
      "Etkinlik geçmişi dışa aktarımı",
      "Rehberli kurulum",
    ],
    cta: { label: "Demo Planla", href: routes.bookDemo },
  },
];

export const pricingRows: PricingRow[] = [
  {
    label: "Ajanlar",
    values: { build: "1", team: "Birden çok", scale: "Çalışma alanı başına" },
  },
  {
    label: "Kanallar",
    values: { build: "Web önizleme", team: "Birden çok", scale: "Birden çok" },
  },
  {
    label: "Onaylı bilgi kaynakları",
    values: { build: INCLUDED, team: INCLUDED, scale: INCLUDED },
  },
  {
    label: "İnsana devretme",
    values: { build: INCLUDED, team: INCLUDED, scale: INCLUDED },
  },
  {
    label: "Ekip rolleri",
    values: {
      build: "Yalnız sahip",
      team: "Beş rolün tümü",
      scale: "Beş rolün tümü",
    },
  },
  {
    label: "CRM ve takvim bağlantıları",
    values: { build: NOT_INCLUDED, team: INCLUDED, scale: INCLUDED },
  },
  {
    label: "Ayrı müşteri çalışma alanları",
    values: { build: NOT_INCLUDED, team: NOT_INCLUDED, scale: INCLUDED },
  },
  {
    label: "Saklama ayarları",
    values: {
      build: "Varsayılan",
      team: "Yapılandırılabilir",
      scale: "Çalışma alanı başına",
    },
  },
];

export const teamShapes = [
  { id: "build", label: "Yalnız ben" },
  { id: "team", label: "Bir satış ekibi" },
  { id: "scale", label: "Birkaç marka" },
] as const;
