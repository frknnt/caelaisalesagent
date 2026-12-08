import {
  Bot,
  Eye,
  FileText,
  Hand,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";

import type { DetailPoint } from "@/types/content";

export const guardrails: DetailPoint[] = [
  {
    icon: Bot,
    title: "Yapay zekâ olduğunu söyler",
    description:
      "İlk mesaj her zaman ziyaretçinin bir yapay zekâ ajanıyla konuştuğunu açıklar.",
  },
  {
    icon: FileText,
    title: "Yanıtlar kaynağını gösterir",
    description:
      "Ürün yanıtları, ekibinizin onayladığı sayfa ve belgelerden gelir.",
  },
  {
    icon: ShieldCheck,
    title: "Uydurma fiyat ya da saat yok",
    description:
      "Fiyat, stok ve uygunluk sistemlerinizden okunur, asla tahmin edilmez.",
  },
  {
    icon: Hand,
    title: "Bir insana her zaman ulaşılabilir",
    description:
      "Ziyaretçi istediği an temsilci isteyebilir. Temsilci katılınca ajan susar.",
  },
  {
    icon: SlidersHorizontal,
    title: "Ruh hâli değil, kurallar karar verir",
    description:
      "Skor, yönlendirme ve limitler belirlediğiniz kriterlere her seferinde aynı şekilde uyar.",
  },
  {
    icon: Eye,
    title: "Hiçbir şey kendiliğinden yayınlanmaz",
    description:
      "Önerilen yanıtlar, formlar ve bilgi değişiklikleri insan onayını bekler.",
  },
];

export interface FeatureSectionCopy {
  id: string;
  nav: string;
  title: string;
  description: string;
  items: { title: string; description: string }[];
}

export const featuresIntro =
  "Cael, web sitenizdeki ziyaretçilerle konuşan bir yapay zekâ satış temsilcisidir. Onayladığınız bilgilerle yanıt verir, lead'i belirlediğiniz kriterlere göre nitelendirir, takibi yürütür ve gerektiğinde konuşmayı ekibinize devreder. Aşağıda her özelliği kısaca anlatıyoruz.";

export const featureSections: FeatureSectionCopy[] = [
  {
    id: "yanitlar",
    nav: "Onaylı yanıtlar",
    title: "Yalnızca onayladığınız bilgiyle konuşur",
    description:
      "Ajan, ekibinizin onaydan geçirdiği sayfa ve belgelerle yanıt verir. Bilmediği bir şey sorulduğunda tahmin yürütmez; bunu açıkça söyler ya da konuşmayı ekibinize aktarır.",
    items: [
      {
        title: "Kaynaklı yanıtlar",
        description:
          "Her ürün yanıtının hangi onaylı kaynaktan geldiği sohbette görünür.",
      },
      {
        title: "Onaydan geçen bilgi",
        description:
          "Yeni eklenen içerik, siz onaylayana kadar yanıtlarda kullanılmaz.",
      },
      {
        title: "Uydurma fiyat yok",
        description:
          "Fiyat, stok ve randevu uygunluğu yalnızca yetkili sisteminizden okunur.",
      },
      {
        title: "Açık kimlik",
        description:
          "İlk mesaj, ziyaretçinin bir yapay zekâ ajanıyla konuştuğunu açıklar.",
      },
    ],
  },
  {
    id: "nitelendirme",
    nav: "Nitelendirme",
    title: "Açıklayabileceğiniz nitelendirme",
    description:
      "Her skor, seçtiğiniz kriterlerin toplamıdır. Lead bir şey söylemediyse skor da bunu belirtir; ekibiniz bir sayının neden o sayı olduğunu her zaman görür.",
    items: [
      {
        title: "Kendi kriterleriniz",
        description:
          "Uygunluk, ihtiyaç, zamanlama ve bütçe kurallarını siz belirlersiniz.",
      },
      {
        title: "Tutarlı skor",
        description:
          "Skor deterministik kurallarla hesaplanır; aynı yanıtlar her zaman aynı skoru verir.",
      },
      {
        title: "Bilinmeyen bilinmeyendir",
        description:
          "Konuşulmayan bir kriter puan almaz ve skorda açıkça görünür.",
      },
      {
        title: "Kısa lead özeti",
        description:
          "Ekibiniz konuşmayı baştan okumadan lead'in durumunu anlar.",
      },
    ],
  },
  {
    id: "takip",
    nav: "Takip ve toplantı",
    title: "Takibi yürütür, toplantıyı ayarlar",
    description:
      "Ajan her lead'in bağlamına göre takip mesajı hazırlar, takviminizde gerçekten boş olan saatleri önerir ve onaylanan görüşmeyi işler.",
    items: [
      {
        title: "Bağlama göre takip",
        description:
          "Takip mesajı, lead'in önceki sorularına ve itirazına göre hazırlanır.",
      },
      {
        title: "Gerçek uygunluk",
        description:
          "Önerilen saatler bağlı takvimde boş olan saatlerdir; ajan saat uydurmaz.",
      },
      {
        title: "İzin kontrolü",
        description:
          "Pazarlama amaçlı mesajlar yalnızca ziyaretçinin onayı varsa gönderilir.",
      },
      {
        title: "Temsilciye bilgi notu",
        description:
          "Görüşmeden önce temsilciye konuşmanın kısa özeti iletilir.",
      },
    ],
  },
  {
    id: "devir",
    nav: "İnsana devir",
    title: "Gerektiğinde ekibinize devreder",
    description:
      "Lead nitelikli eşiğinize ulaştığında ya da bir temsilciyle görüşmek istediğinde konuşma ekibinize geçer. Temsilci devraldığı anda ajan susar.",
    items: [
      {
        title: "Her an açık yol",
        description:
          "Ziyaretçi istediği an bir temsilciyle görüşmek isteyebilir.",
      },
      {
        title: "Ajan susar",
        description:
          "Temsilci konuşmaya katıldığında ajan yanıt vermeyi bırakır.",
      },
      {
        title: "Tüm bağlam",
        description:
          "Temsilci önceki yazışmayı ve lead özetini görür; ziyaretçi derdini baştan anlatmaz.",
      },
      {
        title: "Kurallı yönlendirme",
        description:
          "Hangi durumda kime devredileceğini sizin belirlediğiniz kurallar seçer.",
      },
    ],
  },
  {
    id: "pipeline",
    nav: "Pipeline",
    title: "Her fırsatın bir sahibi var",
    description:
      "Ajan yeni lead'lerle ilgilenir; nitelikli olanlar temsilcilere geçer. Hangi fırsatın kimde olduğunu ve sırada ne olduğunu tek ekranda görürsünüz.",
    items: [
      {
        title: "Net sahiplik",
        description: "Her fırsat ya ajanda ya da bir temsilcide durur.",
      },
      {
        title: "Sıradaki adım",
        description:
          "Her kartta lead'in son durumu ve sıradaki adım görünür.",
      },
      {
        title: "Aşama kuralları",
        description:
          "Fırsatlar belirlediğiniz kurallara göre bir aşamadan diğerine geçer.",
      },
      {
        title: "Kayıt altında",
        description: "Her devir ve riskli her adım kayıt altına alınır.",
      },
    ],
  },
  {
    id: "icgoruler",
    nav: "İçgörüler",
    title: "Alıcıların sürekli ne sorduğunu duyun",
    description:
      "Cael soruları ve itirazları, lead'in kendi sözleriyle konu bazında gruplar; böylece sırada hangi sayfayı ya da yanıtı düzelteceğinizi bilirsiniz.",
    items: [
      {
        title: "Konu grupları",
        description:
          "Sorular ve itirazlar gerçek konuşmalardan konu bazında toplanır.",
      },
      {
        title: "Mesaja bağlantı",
        description:
          "Her konunun ardındaki konuşmalara tek tıkla gidersiniz.",
      },
      {
        title: "Onay bekleyen öneriler",
        description:
          "Önerilen yanıtlar ve bilgi değişiklikleri siz onaylamadan yayına girmez.",
      },
      {
        title: "Eksik bilgi",
        description:
          "Ajanın yanıtlayamadığı sorular ayrı görünür; bilgiyi ekleyip onaylarsınız.",
      },
    ],
  },
];

export const modesSection = {
  id: "modlar",
  nav: "Ajan modları",
  title: "Her satış hareketi için bir mod",
  description: "Biriyle başlayın. İlki çalışınca diğerlerini ekleyin.",
};

export const guardrailsSection = {
  id: "guvenlik",
  nav: "Güvenlik",
  title: "Her ajanla gelen güvenlik sınırları",
  description:
    "Bunlar ayar değil, ürün kurallarıdır. Her modda ve her kanalda geçerlidir.",
};
