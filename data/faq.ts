import type { FaqItem } from "@/types/content";

export const homeFaq: FaqItem[] = [
  {
    id: "what-does-cael-do",
    question: "Cael AI Sales Agent ne yapar?",
    answer:
      "Cael gelen ve giden adaylarla konuşur, ürün sorularını yanıtlar, niyeti nitelendirir, bağlama göre takip eder ve satış ekibiniz için toplantı ayarlar.",
  },
  {
    id: "existing-crm",
    question: "Cael mevcut CRM’imizle çalışabilir mi?",
    answer:
      "Evet. Cael, konuşmaları ve lead etkinliğini yaygın CRM ve satış araçlarıyla senkronize etmek için tasarlandı. Entegrasyonlar sayfası her bağlantının güncel durumunu listeler.",
  },
  {
    id: "human-takeover",
    question: "Bir satış temsilcisi konuşmayı devralabilir mi?",
    answer:
      "Evet. Bir lead belirli bir niyet seviyesine ulaştığında ya da kişisel destek istediğinde konuşma temsilciye yönlendirilebilir. Temsilci devralınca ajan yanıt vermeyi bırakır.",
  },
  {
    id: "customize-messaging",
    question: "Ajanın mesajlarını özelleştirebilir miyiz?",
    answer:
      "Evet. Marka dilini, nitelendirme kriterlerini, onaylı ürün bilgisini, yükseltme kurallarını ve iş akışı davranışını ayarlayabilirsiniz.",
  },
  {
    id: "multiple-channels",
    question: "Cael birden çok kanalı destekliyor mu?",
    answer:
      "Hesabınızda açık entegrasyonlara bağlı olarak Cael web, mesajlaşma, e-posta, CRM ve takvim iş akışları için tasarlandı.",
  },
];

export const pricingFaq: FaqItem[] = [
  {
    id: "why-no-prices",
    question: "Bu sayfada neden sabit fiyat yok?",
    answer:
      "Kullanıma dayalı faturalandırmayı tamamlarken ücretli planlar için teklif veriyoruz. Herhangi bir ücret alınmadan önce yazılı teklif alırsınız; ilk ajanınızı kurmak ücretsiz kalır.",
  },
  {
    id: "credit-card",
    question: "Başlamak için kredi kartı gerekiyor mu?",
    answer:
      "Hayır. Ödeme yöntemi eklemeden bir ajan kurabilir, onaylı bilgi ekleyebilir ve konuşmaları test edebilirsiniz.",
  },
  {
    id: "usage",
    question: "Kullanım olarak ne sayılır?",
    answer:
      "Planlar aktif ajan, açık kanal ve aylık konuşma sayısına göre kapsamlanır. Temsilcinin devraldığı bir konuşma da bir kez sayılır.",
  },
  {
    id: "limits",
    question: "Bir limite ulaştığımızda ne olur?",
    answer:
      "Ajan doğaçlama yapmaz. Yeni konuşmalar iletişim formunuza düşer ya da doğrudan bir temsilciye gider; hesap sahiplerine bildirim gönderilir.",
  },
  {
    id: "change-plan",
    question: "Planı sonradan değiştirebilir miyiz?",
    answer:
      "Evet. Kanal, ajan veya site sayınız değiştikçe planlar arasında geçiş yapabilirsiniz. Bilgileriniz ve konuşma geçmişiniz yerinde kalır.",
  },
];

export const supportFaq: FaqItem[] = [
  {
    id: "first-agent",
    question: "İlk ajanımı nasıl kurarım?",
    answer:
      "Bir ajan modu seçin, yanıt verebileceği sayfa ve belgeleri ekleyin, nitelendirme sorularınızı belirleyin, ardından yayınlamadan önce önizlemede test edin. Dokümantasyon her adımı anlatır.",
  },
  {
    id: "wrong-answer",
    question: "Ajan katılmadığım bir yanıt verdi. Ne yapmalıyım?",
    answer:
      "Konuşmayı açın, yanıtın hangi kaynağı kullandığına bakın ve o kaynağı düzeltin ya da kaldırın. Ajanın hazırladığı hiçbir şey bir insan onaylamadan bilgi tabanınıza eklenmez.",
  },
  {
    id: "take-over",
    question: "Canlı bir konuşmayı nasıl devralırım?",
    answer:
      "Gelen kutusunda Devral’ı seçin. Ajan hemen susar ve ziyaretçi bir insanın katıldığını görür.",
  },
  {
    id: "invite",
    question: "Bir ekip arkadaşımı nasıl davet ederim?",
    answer:
      "Sahipler ve yöneticiler davet gönderip bir rol seçebilir: yönetici, editör, satış veya görüntüleyici. Davetlerin süresi yedi gün sonra dolar.",
  },
  {
    id: "sign-in-trouble",
    question: "Giriş yapamıyorum. Neyi kontrol etmeliyim?",
    answer:
      "Davetinizin gönderildiği e-posta adresini kullandığınızdan emin olun. Davetinizin süresi dolduysa bir sahip veya yöneticiden yenisini isteyin.",
  },
];
