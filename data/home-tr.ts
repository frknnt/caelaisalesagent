import type { FaqItem } from "@/types/content";

/** Turkish home page copy. Every number below is a product rule, not a metric. */

export const heroCopy = {
  eyebrow: ["Yapay zekâ satış temsilcisi", "Web · WhatsApp · E-posta · CRM"],
  title: "Kendi Yapay Zekâ Satış Temsilcinizi Kurun",
  description:
    "Her ziyaretçiyle anında konuşan, ihtiyacı nitelendiren ve toplantıyı takviminize yazan güvenli bir satış ajanı. Yalnızca onayladığınız bilgilerle.",
  primary: "Ücretsiz Başla",
  secondary: "Demo planla",
  note: "Kredi kartı gerekmez. Kurulumdan önce ajanınızı kendi bilgilerinizle ücretsiz test edersiniz.",
};

export interface HomeStat {
  id: string;
  prefix?: string;
  value: number;
  /** Counters animate from this value; 0 → 99 counts up, 99 → 0 counts down. */
  from: number;
  suffix?: string;
  text: string;
}

export const homeStats: HomeStat[] = [
  {
    id: "always-on",
    prefix: "7/",
    value: 24,
    from: 0,
    text: "Gece, hafta sonu ya da bayram fark etmez; her ziyaretçi anında karşılanır.",
  },
  {
    id: "approved",
    prefix: "%",
    value: 100,
    from: 0,
    text: "Yanıtlar yalnızca sizin onaydan geçirdiğiniz bilgi kaynaklarından üretilir.",
  },
  {
    id: "invented",
    value: 0,
    from: 99,
    text: "Uydurulmuş fiyat, stok ya da randevu. Bu değerler her zaman sisteminizden gelir.",
  },
  {
    id: "handoff",
    value: 1,
    from: 0,
    suffix: " tık",
    text: "Temsilciniz devraldığı anda ajan susar; kontrol her zaman ekibinizdedir.",
  },
];

export const commandCopy = {
  title: "Satış Operasyon Merkezi",
  description:
    "Ajanınızın yürüttüğü her konuşmayı, lead skorunu ve devri tek ekrandan canlı izleyin.",
};

export const glassCards = [
  {
    id: "qualify",
    title: "Anında Lead Nitelendirme",
    description:
      "Niyeti, bütçeyi, aciliyeti ve uygunluğu konuşma sürerken çıkarır; skoru ve özeti ekibinize hazır iletir.",
  },
  {
    id: "follow-up",
    title: "Otonom Takip Motoru",
    description:
      "Her lead'in bağlamına göre doğru anda takip mesajı hazırlar, uygun saatleri sunar ve toplantıyı takviminize işler.",
  },
] as const;

export const glassMinorCards = [
  {
    id: "knowledge",
    title: "Onaylı Bilgi Kaynakları",
    description:
      "Ajan yalnızca onaydan geçirdiğiniz içerikle konuşur; fiyat ve stok her zaman sisteminizden gelir.",
  },
  {
    id: "handoff",
    title: "Tek Tıkla İnsana Devir",
    description:
      "Temsilciniz devraldığı anda ajan susar; konuşma özetiyle birlikte ekibinize geçer.",
  },
  {
    id: "always-on",
    title: "7/24 Anında Yanıt",
    description:
      "Gece, hafta sonu ya da bayram fark etmez; her ziyaretçi beklemeden karşılanır.",
  },
] as const;

export const manifesto =
  "Cael sıradan bir sohbet botu değil; onayladığınız bilgiyle konuşan, her lead'i aynı kurallarla değerlendiren ve kontrolü hiçbir zaman elinizden almayan bir satış katmanıdır.";

export const systemCopy = {
  status: "Sistem durumu: aktif",
  description:
    "Ajanınızın neyi bilip neyi söyleyebileceğini siz belirlersiniz. Bilgi kaynakları onaydan geçer, skorlar deterministik kurallarla hesaplanır ve riskli her adım kayıt altına alınır.",
  points: [
    "Her müşterinin verisi ayrı tutulur; bir hesabın bilgisi diğerine asla karışmaz.",
    "Temsilci devraldığında ajan susar; insana devretme yolu her an açıktır.",
    "CRM, takvim ve webhook bağlantılarıyla mevcut satış akışınıza oturur.",
    "Fiyat, stok ve randevu uygunluğu yalnızca yetkili sistemden okunur.",
  ],
};

export const faqCopy = {
  eyebrow: "Sık sorulanlar",
  description:
    "Cael'in ne yaptığı, kontrolün kimde kaldığı ve mevcut araçlarınıza nasıl uyduğu hakkında net yanıtlar.",
  title: "Cael hakkında bilmeniz gereken her şey.",
  cta: "Destekle iletişime geç",
};

export const homeFaqTr: FaqItem[] = [
  {
    id: "what-does-cael-do",
    question: "Cael tam olarak ne yapar?",
    answer:
      "Cael gelen ziyaretçilerle konuşur, ürün sorularını onaylı bilgilerle yanıtlar, satın alma niyetini nitelendirir, bağlama göre takip eder ve satış ekibiniz için toplantı ayarlar.",
  },
  {
    id: "existing-crm",
    question: "Mevcut CRM'imizle çalışır mı?",
    answer:
      "Evet. Konuşmalar ve lead hareketleri yaygın CRM ve satış araçlarıyla eşitlenecek şekilde tasarlandı. Her bağlantının güncel durumu Entegrasyonlar sayfasında listelenir.",
  },
  {
    id: "human-takeover",
    question: "Bir satış temsilcisi konuşmayı devralabilir mi?",
    answer:
      "Evet. Lead belirli bir niyet seviyesine ulaştığında ya da kişisel destek istediğinde konuşma temsilciye yönlendirilir. Temsilci devraldığı anda ajan yanıt vermeyi bırakır.",
  },
  {
    id: "invented-values",
    question: "Ajan fiyat ya da stok bilgisi uydurur mu?",
    answer:
      "Hayır. Fiyat, iskonto, stok, randevu uygunluğu ve ödeme sonucu her zaman yetkili sisteminizden okunur. Bilgi yoksa ajan tahmin yürütmez, sizi ya da temsilcinizi devreye alır.",
  },
  {
    id: "customize-messaging",
    question: "Ajanın konuşma dilini özelleştirebilir miyiz?",
    answer:
      "Evet. Marka sesi, nitelendirme kriterleri, onaylı ürün bilgisi, devretme kuralları ve iş akışı davranışı ekibiniz tarafından ayarlanır.",
  },
  {
    id: "multiple-channels",
    question: "Hangi kanalları destekliyor?",
    answer:
      "Cael web, mesajlaşma, e-posta, CRM ve takvim akışları için tasarlandı. Kullanabileceğiniz kanallar hesabınızda etkin olan entegrasyonlara bağlıdır.",
  },
  {
    id: "credit-card",
    question: "Başlamak için kredi kartı gerekiyor mu?",
    answer:
      "Hayır. Ödeme yöntemi eklemeden bir ajan kurabilir, onaylı bilgi ekleyebilir ve konuşmaları test edebilirsiniz.",
  },
];
