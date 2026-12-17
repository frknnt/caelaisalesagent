import type { Article } from "@/types/content";

export const posts: Article[] = [
  {
    slug: "reply-speed-is-not-the-goal",
    title: "Amaç yanıt hızı değil, işe yarar bir ilk yanıttır.",
    description:
      "İlk yanıtın içeriği neden bir saniye daha kazanmaktan daha önemlidir.",
    category: "Satış konuşmaları",
    readingTime: "4 dk okuma",
    intro:
      "Yapay zekâ ajanlarına bakan çoğu ekip hızla başlar. Ölçmesi de göstermesi de kolaydır. Ama hiçbir şey söylemeyen hızlı bir yanıt, beklemeyi yalnızca bir sonraki mesaja taşır.",
    sections: [
      {
        heading: "Ziyaretçi aslında ne soruyor",
        paragraphs: [
          "Biri araçlarıyla entegre olup olmadığınızı sorduğunda, sizden satın almanın kendisine iş çıkarıp çıkarmayacağını bilmek ister. Sorunun yalnız harfiyen anlamını yanıtlayıp ardındaki kaygıyı görmezden gelen bir yanıt hızlı ama faydasız hissettirir.",
          "İşe yarar bir ilk yanıt üç şey yapar: yanıtlar, yanıtın nereden geldiğini gösterir ve sonraki adımı önerir.",
        ],
      },
      {
        heading: "Daha az söyleyin, kanıtla",
        paragraphs: [
          "Tek bir cümle ve geldiği sayfanın bağlantısı, dört paragraf heyecandan daha fazla güven verir. Onaylı bir kaynak yoksa dürüst yanıt, bunu söyleyip bir insanı dahil etmektir.",
        ],
      },
      {
        heading: "Sonrasında olanı ölçün",
        paragraphs: [
          "Yalnız yanıt süresine değil, ilk yanıtların kaçının ziyaretçiden ikinci bir mesaj getirdiğine bakın. Bu sayı yanıtın okunmaya değip değmediğini gösterir.",
        ],
      },
    ],
  },
  {
    slug: "what-ai-should-never-decide",
    title: "Bir satış ajanının asla tek başına karar vermemesi gereken beş şey",
    description:
      "Fiyat, iskonto, stok, uygunluk ve ödemeler sistemlere ve insanlara aittir.",
    category: "Güvenlik sınırları",
    readingTime: "5 dk okuma",
    intro:
      "Bir dil modeli, birinin ne istediğini anlamakta iyidir. Ama bir fiyat listesi değildir. Bu çizgiyi erken çekmek, bir yapay zekâ ajanını müşterilerin karşısına güvenle çıkarmanın yoludur.",
    sections: [
      {
        heading: "Liste",
        paragraphs: [
          "Bu bilgilerin işletmenizde bir sahibi vardır. Ajan bunları okumalı, asla kendisi üretmemelidir.",
        ],
        list: [
          "Fiyat: fiyat listenizden veya teklif aracınızdan okunur",
          "İskonto: bir insan tarafından onaylanır",
          "Stok: envanterden okunur",
          "Uygunluk: canlı takvimden okunur",
          "Ödeme durumu: faturalandırma sisteminizden okunur",
        ],
      },
      {
        heading: "Sistem sessiz kaldığında ne yapmalı",
        paragraphs: [
          "Bağlantılar bazen başarısız olur. Kaynak yanıt vermediğinde ajan bilgiyi doğrulayamadığını söylemeli ve konuşmayı devretmelidir. Kısa bir gecikme, tutamayacağınız bir sözden ucuzdur.",
        ],
      },
      {
        heading: "Bu neden satışa yardımcı olur",
        paragraphs: [
          "Alıcılar kısa bir beklemeyi affeder. Değişen bir teklifi nadiren affederler. Net sınırlar, diğer her yanıtı daha inandırıcı kılar.",
        ],
      },
    ],
  },
  {
    slug: "follow-up-without-being-a-nuisance",
    title: "Rahatsız etmeden nasıl takip edilir",
    description:
      "Her mesaja bir neden, her diziye bir son ve her lead’e bir çıkış yolu verin.",
    category: "Takip",
    readingTime: "4 dk okuma",
    intro:
      "Otomatik takibin kötü bir ünü var, çünkü çoğu sürdürdüğünü iddia ettiği konuşmayı görmezden gelir. Üç alışkanlık sorunun büyük kısmını çözer.",
    sections: [
      {
        heading: "Her mesajın bir nedeni olmalı",
        paragraphs: [
          "Lead’in son sorduğu şeye değinin ve yeni bir şey ekleyin: bir yanıt, bir belge, bir görüşme saati. Eklenecek yeni bir şey yoksa göndermeyin.",
        ],
      },
      {
        heading: "Her dizinin bir sonu olmalı",
        paragraphs: [
          "İlk mesajı yazmadan önce sonuncusuna karar verin. Lead’e bunun son mesaj olduğunu ve konuşmayı nasıl yeniden başlatabileceğini söyleyin.",
        ],
      },
      {
        heading: "Her lead’in bir çıkış yolu olmalı",
        paragraphs: [
          "Her gönderimden önce, her kanalda izinleri ve vazgeçme taleplerini kontrol edin. Sessizlik de bir sinyaldir; öyle davranın.",
        ],
      },
    ],
  },
  {
    slug: "the-lead-summary-your-rep-will-read",
    title: "Temsilcinizin gerçekten okuyacağı lead özeti",
    description:
      "İlk görüşmeden önce kırk mesajlık dökümün yerini alan dört satır.",
    category: "Devretme",
    readingTime: "3 dk okuma",
    intro:
      "Temsilciler uzun notları atlar. Özeti okumak konuşmanın kendisinden uzun sürüyorsa hiç okunmaz. İşte tek ekrana sığan bir format.",
    sections: [
      {
        heading: "Dört satır",
        paragraphs: ["Bu sırayla yazın ve durun."],
        list: [
          "Kim oldukları ve neden burada oldukları",
          "Ne sordukları, kendi sözleriyle",
          "Onlara ne söylendiği, kaynağıyla",
          "Sonraki adım ve sahibi",
        ],
      },
      {
        heading: "Sıfatları çıkarın",
        paragraphs: [
          "Sıcak veya umut verici gibi kelimeler görüştür. Bir tarih, ekip büyüklüğü ya da alıntılanmış bir cümle kanıttır. Sonucu temsilci çıkarsın.",
        ],
      },
      {
        heading: "Bilinmeyeni işaretleyin",
        paragraphs: [
          "Bütçenin konuşulmadığını söyleyen bir özet, hiçbir şey söylemeyen bir özetten daha faydalıdır. Temsilciye tam olarak nereden başlayacağını söyler.",
        ],
      },
    ],
  },
];

export function findArticle(list: Article[], slug: string) {
  return list.find((article) => article.slug === slug);
}
