import type { AgentMode } from "@/types/content";

export const agentModes: AgentMode[] = [
  {
    id: "qualifier",
    name: "Nitelendirici",
    tagline: "Uygunluğu ve niyeti bulur",
    summary:
      "Ekibinizin soracağı soruları tek tek sorar ve yanıtları belirlediğiniz kriterlere göre puanlar.",
    handles: [
      "Bütçe, zamanlama ve ekip büyüklüğü soruları",
      "Kendi kurallarınıza göre uygunluk kontrolü",
      "Kısa ve okunaklı bir lead özeti",
    ],
    handsOver: "Lead, nitelikli eşiğinize ulaştığında.",
  },
  {
    id: "inbound-sdr",
    name: "Gelen SDR",
    tagline: "İlk yanıtı verir",
    summary:
      "Yeni ziyaretçileri karşılar, yapay zekâ olduğunu söyler ve ürün sorularını onayladığınız bilgilerle yanıtlar.",
    handles: [
      "Açık her kanalda ilk yanıtlar",
      "Kaynağı eklenmiş ürün yanıtları",
      "Bölge, segment veya ürüne göre yönlendirme",
    ],
    handsOver: "Ziyaretçi bir insan ya da özel teklif istediğinde.",
  },
  {
    id: "follow-up",
    name: "Takip Ajanı",
    tagline: "Fırsatları canlı tutar",
    summary:
      "Sessizleşen konuşmalara, genel bir hatırlatma yerine lead’in son sorduğu konuya dayalı bir mesajla döner.",
    handles: [
      "Net bir durma kuralı olan zamanlı takipler",
      "Önceki konuşmalardan gelen bağlam",
      "Her mesajdan önce abonelikten çıkma kontrolü",
    ],
    handsOver: "Lead, koşullarla ilgili bir soruyla yanıt verdiğinde.",
  },
  {
    id: "meeting-booker",
    name: "Toplantı Ayarlayıcı",
    tagline: "Takvimi doldurur",
    summary:
      "Sahibin takviminde gerçekten boş olan saatleri önerir ve toplantıyı konuşmanın içinde onaylar.",
    handles: [
      "Bağlı takvimden canlı uygunluk",
      "Saat dilimleri, hatırlatmalar ve yeniden planlama",
      "Görüşmeden önce temsilciye bilgi notu",
    ],
    handsOver: "Uygun bir saat bulunmadığında.",
  },
  {
    id: "reactivation",
    name: "Yeniden Kazanım Ajanı",
    tagline: "Eski ilgiyi yeniden açar",
    summary:
      "İlk sorularıyla ilgili bir şey değiştiğinde geçmiş fırsatlarla yeniden bağlantı kurar.",
    handles: [
      "Kapanmış veya duraksamış fırsatlardan listeler",
      "İlk itiraza bağlı mesajlar",
      "Her iletişimden önce izin kontrolü",
    ],
    handsOver: "Geçmiş bir lead yeni bir niyet gösterdiği anda.",
  },
];
