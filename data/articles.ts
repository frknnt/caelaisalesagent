import type { Article } from "@/types/content";

export const guides: Article[] = [
  {
    slug: "launch-your-first-agent",
    title: "İlk ajanınızı yayına alın",
    description:
      "Tek bir görev seçin, onaylı bilgi ekleyin, gerçek sorularla test edin, sonra yayınlayın.",
    category: "Başlangıç",
    readingTime: "5 dk okuma",
    intro:
      "En hızlı yayınlar dar başlar: tek ajan, tek sayfa, tek görev. Bu rehber sizi boş bir çalışma alanından ziyaretçilerin karşısına çıkarmaktan içiniz rahat olacak bir ajana götürür.",
    sections: [
      {
        heading: "Tek bir görev seçin",
        paragraphs: [
          "Ekibinizin en çok tekrarladığı konuşmayla başlayın. Birçok ekip için bu, fiyat ya da iletişim sayfasındaki ilk yanıttır. Ona uyan ajan modunu seçin, diğerlerini sonraya bırakın.",
        ],
      },
      {
        heading: "Yalnız arkasında durabileceğiniz bilgiyi ekleyin",
        paragraphs: [
          "Ajan, onayladığınız sayfa ve belgelerden yanıt verir. Bir sayfa güncel değilse eklemeden önce düzeltin. Beş doğru sayfa, elli belirsiz sayfadan iyidir.",
        ],
        list: [
          "Ürün ve hizmet açıklamaları",
          "Teslimat, kurulum ve destek koşulları",
          "Temsilcilerinizin zaten e-postayla gönderdiği yanıtlar",
        ],
      },
      {
        heading: "Selamlamadan önce devretmeyi yazın",
        paragraphs: [
          "Bir insanın ne zaman devralacağına ve bu kişinin kim olacağına karar verin. Net bir devretme diğer her kararı kolaylaştırır, çünkü ajanın her zaman gidebileceği güvenli bir yer olur.",
        ],
      },
      {
        heading: "Zor sorularla test edin",
        paragraphs: [
          "Gerçek e-postalardan, yanıtlamak istemeyeceklerinizi de içeren on soru toplayın. Bunları önizlemede çalıştırın ve her yanıtı kaynağıyla birlikte okuyun. Hepsini göndermiş olmaktan memnun olacağınızda yayınlayın.",
        ],
      },
    ],
  },
  {
    slug: "write-qualification-criteria",
    title: "Sağlam nitelendirme kriterleri yazın",
    description:
      "En iyi temsilcinizin dikkat ettiği şeyleri, ajanın her seferinde uygulayabileceği kurallara dönüştürün.",
    category: "Nitelendirme",
    readingTime: "6 dk okuma",
    intro:
      "Bir lead skoru ancak iki kişi neden yüksek olduğu konusunda hemfikirse işe yarar. İyi kriterler kısa, gözlemlenebilir ve lead’in gerçekten söylediği bir şeye bağlıdır.",
    sections: [
      {
        heading: "Kapanmış fırsatlardan başlayın",
        paragraphs: [
          "Kazandığınız birkaç fırsata ve kaybettiğiniz birkaç fırsata bakın. Her birinde ilk konuşmada neyin doğru olduğunu listeleyin. İki liste arasındaki fark ilk taslağınızdır.",
        ],
      },
      {
        heading: "Dört beş sinyalle sınırlı tutun",
        paragraphs: [
          "Her ek soru size yanıt kaybettirir. Çoğu ekibin uygunluk, ihtiyaç, zamanlama ve karar vericiye ihtiyacı vardır. Bütçe sorusunu yalnız yanıt bir sonraki adımı değiştiriyorsa ekleyin.",
        ],
        list: [
          "Uygunluk: iyi hizmet verdiğiniz türden bir şirket mi?",
          "İhtiyaç: sorunu kendi sözleriyle ifade edebiliyorlar mı?",
          "Zamanlama: onlar için önemli bir tarih var mı?",
          "Karar: süreçte başka kim olacak?",
        ],
      },
      {
        heading: "Bilinmeyeni geçerli bir yanıt yapın",
        paragraphs: [
          "Lead bir şey söylemediyse, söylemediğini kaydedin. Bütçe tahmin eden bir ajan, bunu geri almak zorunda kalan temsilciye iş çıkarır.",
        ],
      },
      {
        heading: "Sınırdakileri her ay gözden geçirin",
        paragraphs: [
          "Eşiğinizin hemen üstünde ve hemen altında kalan lead’leri okuyun. Sonuca katılmıyorsanız tek tek skoru değil, kuralı değiştirin.",
        ],
      },
    ],
  },
  {
    slug: "design-a-human-handoff",
    title: "İnsanların güvendiği bir devretme tasarlayın",
    description:
      "Temsilcinin ne zaman devreye gireceğine, önce ne göreceğine ve ziyaretçiye ne söyleneceğine karar verin.",
    category: "Devretme",
    readingTime: "4 dk okuma",
    intro:
      "Devretme, bir konuşmanın ilişkiye dönüştüğü andır. Ziyaretçi neler olduğunu bildiğinde ve temsilci hiçbir şeyi iki kez sormak zorunda kalmadığında işe yarar.",
    sections: [
      {
        heading: "Tetikleyicileri belirleyin",
        paragraphs: [
          "Her zaman bir insana ulaşması gereken durumları yazın. Doğrudan bir insan talebi her zaman listededir.",
        ],
        list: [
          "Ziyaretçi bir insan istiyor",
          "Soru özel koşullar veya indirimle ilgili",
          "Lead nitelikli eşiğinize ulaştı",
          "Ajanın yanıt için onaylı bir kaynağı yok",
        ],
      },
      {
        heading: "Temsilciye döküm değil, özet verin",
        paragraphs: [
          "İlk ekran lead’in kim olduğunu, ne istediğini, ne söz verildiğini ve sonraki adımı göstermeli. Konuşmanın tamamı bir tık uzakta kalır.",
        ],
      },
      {
        heading: "Ziyaretçiye söyleyin",
        paragraphs: [
          "Bir insanın katıldığını söyleyin ve gerçekçi bir süre verin. Kimse müsait değilse bunu söyleyin ve görüşme için bir saat önerin. Ajanın asla temsilci gibi davranmasına izin vermeyin.",
        ],
      },
    ],
  },
  {
    slug: "consent-and-retention",
    title: "İzin ve saklama ayarlarını kurun",
    description:
      "İletişim verisini neden ve ne kadar süre tuttuğunuzu, birinin nasıl vazgeçebileceğini kaydedin.",
    category: "Veri",
    readingTime: "5 dk okuma",
    intro:
      "Satış konuşmaları kişisel veri içerir. Neyi tuttuğunuza, neden tuttuğunuza ve ne zaman sileceğinize baştan karar verin ki sonra kimse doğaçlama yapmak zorunda kalmasın. Bu rehber hukuki tavsiye değil, pratik yönlendirmedir.",
    sections: [
      {
        heading: "Yanıtlamayı pazarlamadan ayırın",
        paragraphs: [
          "Birinin sorusunu yanıtlamak, ona pazarlama yapma izni vermez. Pazarlama iznini ayrıca isteyin, işaretsiz bırakın ve isteğe bağlı yapın.",
        ],
      },
      {
        heading: "Kanıtı saklayın",
        paragraphs: [
          "Her izin için amacı, gösterilen metnin sürümünü, zamanı ve nerede verildiğini saklayın. Metin değişirse sürüm de değişir.",
        ],
      },
      {
        heading: "Bir saklama süresi seçin",
        paragraphs: [
          "Nitelikli olmayan konuşmalar için bir süre, aktif fırsatlar için daha uzun bir süre seçin. Kısa olanı savunmak daha kolaydır. İkisini de şirketinizde gizlilikten sorumlu kişiyle gözden geçirin.",
        ],
      },
      {
        heading: "Vazgeçme taleplerine her yerde uyun",
        paragraphs: [
          "Bir kanaldaki vazgeçme talebi, tüm kanallardaki otomatik takibi durdurmalıdır. Bu yolu selamlamayı test ettiğiniz gibi test edin.",
        ],
      },
    ],
  },
];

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
