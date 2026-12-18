export type HelpIconKey =
  "rocket" | "palette" | "book" | "sparkles" | "headset" | "shield";

export type HelpGuideSection = {
  heading: string;
  body: string;
  steps?: string[];
};

export type HelpGuide = {
  slug: string;
  title: string;
  summary: string;
  readTime: string;
  intro: string;
  sections: HelpGuideSection[];
  tip?: string;
};

export type HelpCategory = {
  id: string;
  icon: HelpIconKey;
  title: string;
  description: string;
  guides: HelpGuide[];
};

export const helpCategories: HelpCategory[] = [
  {
    id: "baslangic",
    icon: "rocket",
    title: "Başlangıç ve kurulum",
    description:
      "İlk AI satış temsilcinizi kurun, alan adınızı doğrulayın ve sitenize ekleyin.",
    guides: [
      {
        slug: "ilk-temsilciyi-kurma",
        title: "İlk temsilcinizi adım adım kurun",
        summary: "Boş bir çalışma alanından yayına hazır ilk temsilciye geçiş.",
        readTime: "3 dk okuma",
        intro:
          "Cael'de her web sitesi kendi bilgi kaynaklarına, görünümüne ve davranış kurallarına sahip bağımsız bir AI satış temsilcisiyle çalışır. Kurulum için kod bilgisi gerekmez.",
        sections: [
          {
            heading: "1. İşletme bilgilerini tanımlayın",
            body: "Temsilcinin yanıt üretebilmesi için önce onaylı bir bilgi kaynağına ihtiyacı vardır. Web sitenizin adresini girerek ya da işletmenizi anlatan temel bir metin yazarak başlayabilirsiniz.",
            steps: [
              "Temsilciler ekranından Yeni temsilci seçeneğini açın.",
              "Hızlı kurulum sihirbazı ile işletme adınızı ve ilk bilgi kaynağınızı girin.",
              "Oluşturulan kaynağı onaylayarak temsilcinin kullanmasına izin verin.",
            ],
          },
          {
            heading: "2. Önizlemede test edin ve yayınlayın",
            body: "Taslak ayarlar siz yayınlayana kadar canlı ziyaretçilere yansımaz. Gerçek müşteri soruları sorarak yanıtları ve alıntı kaynaklarını kontrol ettikten sonra yayına alabilirsiniz.",
          },
        ],
        tip: "Onaylı bilgi kaynağı olmadan temsilci fiyat veya politika uydurmaz; ziyaretçiyi güvenle ekibinize yönlendirir.",
      },
      {
        slug: "alan-adi-ve-embed-kodu",
        title: "Alan adı doğrulama ve sitenize kod ekleme",
        summary:
          "Önizleme ve canlı alan adları nasıl çalışır, tek satır kod nereye yapıştırılır?",
        readTime: "3 dk okuma",
        intro:
          "Cael widget'ı yalnızca doğruladığınız alan adlarında çalışır. Bu sayede kurulum kodunuz başka bir sitede izinsiz olarak kullanılamaz.",
        sections: [
          {
            heading: "Önizleme ve canlı ortam farkı",
            body: "Kurulum sırasında verilen önizleme anahtarı test amaçlıdır ve 30 gün boyunca çalışır. Canlı siteye geçmeden önce alan adınızı doğrulayıp canlı kurulum kodunu kullanmanız gerekir.",
          },
          {
            heading: "Tek satır kodu sitenize ekleme",
            body: "Kurulum bölümünden kopyaladığınız script etiketini web sitenizin <head> bölümüne yapıştırmanız yeterlidir.",
            steps: [
              "Temsilcinizin Test ve yayın bölümünden canlı alan adınızı doğrulayın.",
              "Üretilen tek satır kurulum kodunu kopyalayın.",
              "Web sitenizin şablonunda </head> etiketinin hemen öncesine ekleyin ve sayfayı yenileyin.",
            ],
          },
        ],
        tip: "Widget sitenizde görünmüyorsa tarayıcı adresindeki alan adının (www dahil/hariç) doğrulanan alan adıyla eşleştiğini kontrol edin.",
      },
      {
        slug: "planlar-ve-kota-mantigi",
        title: "Planlar, temsilci hakkı ve mesaj kotası",
        summary:
          "Paket limitleri, dönem yenilemesi ve kullanım sayaçları nasıl işler?",
        readTime: "2 dk okuma",
        intro:
          "Hesabınızı ve planınızı Cael ekibi açar; plan atanana kadar hesap “Plan bekliyor” durumunda kalır. Paketiniz; kaç temsilci/site oluşturabileceğinizi, dönemlik mesaj hakkınızı ve ekip/bağlantı sınırlarınızı belirler.",
        sections: [
          {
            heading: "Temsilci hakkı nasıl hesaplanır?",
            body: "Her temsilci bir site ve bir ajan kaydından oluşur. Temsilciler ekranında aktif kullanımınızı ve paketinizde kalan hakkı görebilirsiniz. Sınıra ulaştığınızda yeni temsilci oluşturma kilitlenir ve plan yükseltme seçeneği sunulur.",
          },
          {
            heading: "Mesaj kotası ve uyarılar",
            body: "Dönem içindeki her temsilci yanıtı mesaj kotasından düşer. Uyarı eşiğine yaklaştığınızda Hesap ayarları > Uyarılar bölümünde bildirim görürsünüz; yeni dönem başladığında sayaç sıfırlanır.",
          },
        ],
      },
    ],
  },
  {
    id: "temsilci",
    icon: "palette",
    title: "Temsilci görünümü ve davranışı",
    description:
      "Widget tasarımını, konuşma dilini, başlatıcı soruları ve davranış kurallarını özelleştirin.",
    guides: [
      {
        slug: "rol-ve-davranis-ayarlari",
        title: "Rol, ton ve davranış kurallarını ayarlama",
        summary:
          "Temsilcinin kendini nasıl tanıtacağı, hangi tonla yazacağı ve ne zaman devredeceği.",
        readTime: "3 dk okuma",
        intro:
          "Temsilcinizin satış tarzını, hitap biçimini ve yanıt sınırlarını Rol ve davranış ayarlarından yönetebilirsiniz. Cael ilk etkileşimde yapay zeka olduğunu ziyaretçiye şeffaf biçimde belirtir.",
        sections: [
          {
            heading: "Kişilik ve çalışma modu",
            body: "Temsilciyi Otomatik yanıt, Gölge mod (taslaklar onayda) veya Kapalı olarak çalıştırabilirsiniz. Acil bir durumda temsilci genel bakışındaki Duraklat düğmesiyle yanıtları anında durdurabilirsiniz.",
          },
          {
            heading: "Güvenli talimat yazımı",
            body: "Kısa, net ve çelişkisiz kurallar en iyi sonucu verir. Ziyaretçinin yazdığı mesajlar sistem talimatı olarak çalıştırılmaz; temsilci yalnızca sizin onaylı ayarlarınıza ve kaynaklarınıza uyar.",
          },
        ],
      },
      {
        slug: "widget-gorunumu-ve-baslaticilar",
        title: "Widget görünümü, renkler ve başlatıcı sorular",
        summary:
          "Marka rengi, başlık, alt başlık, düğme yazısı ve ekran konumu ayarları.",
        readTime: "2 dk okuma",
        intro:
          "Sohbet penceresinin markanızla bütünleşmesi için renk, başlık, alt başlık, açma düğmesi yazısı, kenar boşlukları ve ekran konumunu (sağ alt / sol alt) özelleştirebilirsiniz.",
        sections: [
          {
            heading: "Başlatıcı sorular neden önemlidir?",
            body: "Ziyaretçiler boş bir sohbet kutusuna ne yazacağını her zaman bilemez. En sık sorulan 2–3 soruyu başlatıcı olarak eklemek sohbet başlatma oranını belirgin biçimde artırır.",
          },
          {
            heading: "Canlı önizleme ile kontrol",
            body: "Görünüm ekranında yaptığınız değişiklikler sağdaki önizlemede anında görünür. Kaydettiğinizde değişiklikler canlı widget'a uygulanır.",
          },
        ],
      },
      {
        slug: "isletme-turu-secimi",
        title: "İşletme türünü (hattı) seçme ve değiştirme",
        summary:
          "Genel, E-ticaret veya Konaklama düzeni paneli nasıl şekillendirir?",
        readTime: "2 dk okuma",
        intro:
          "Çalışma alanınız için seçtiğiniz işletme türü (Genel, E-ticaret veya Konaklama), önerilen kurulum adımlarını ve entegrasyon kataloğunu sektörünüze göre düzenler.",
        sections: [
          {
            heading: "Planı veya fiyatı değiştirir mi?",
            body: "Hayır. İşletme türü yalnızca panel rehberliğini ve şablon önerilerini şekillendirir; paket haklarınız ve faturalandırmanız değişmez.",
          },
        ],
      },
    ],
  },
  {
    id: "bilgi",
    icon: "book",
    title: "Bilgi kaynakları ve doğruluk",
    description:
      "Web sitenizden, belgelerinizden ve SSS metinlerinden onaylı bilgi havuzu oluşturun.",
    guides: [
      {
        slug: "bilgi-kaynagi-ekleme-ve-onay",
        title: "Web sitesi, belge ve metin ekleme",
        summary: "Kaynaklar nasıl taranır ve onay süreci neden zorunludur?",
        readTime: "3 dk okuma",
        intro:
          "Temsilciniz yalnızca sizin onayladığınız kaynakları kullanarak yanıt üretir. Web sayfaları, yüklediğiniz dokümanlar ve elle girdiğiniz SSS metinleri önce incelemeye düşer.",
        sections: [
          {
            heading: "Kaynak ekleme adımları",
            body: "Eğitim bölümünden URL, dosya veya düz metin ekleyebilirsiniz. İçerik işlendikten sonra onayladığınız anda temsilci bu bilgiyi kullanmaya başlar.",
            steps: [
              "Temsilcinizin Eğitim sayfasını açın.",
              "Web sayfası, dosya veya metin sekmesinden kaynağınızı ekleyin.",
              "İçeriği kontrol edip onaylayın; eski veya güncel olmayan kaynakları istediğiniz zaman silebilirsiniz.",
            ],
          },
        ],
        tip: "Kısa, güncel ve başlıklarla ayrılmış metinler temsilcinin doğru parçayı bulmasını kolaylaştırır.",
      },
      {
        slug: "bilgi-aciklari-ve-alintilar",
        title: "Bilgi açıklarını bulma ve yanıt kalitesini artırma",
        summary:
          "Kaynak gösteremediği soruları yakalayıp eksik bilgiyi ekleyin.",
        readTime: "2 dk okuma",
        intro:
          "Temsilci bir soruya onaylı kaynaklarınızda yanıt bulamadığında tahmin yürütmez; konuşmayı ekibinize devreder ve bu soru 'Kaynak gösteremediği yanıtlar' altında işaretlenir.",
        sections: [
          {
            heading: "Eksik bilgileri düzenli kapatma",
            body: "Temsilci genel bakışındaki 'Kaynak gösteremediği yanıtlar' sayacına tıklayarak ilgili sohbetleri süzebilirsiniz. Bu soruları SSS metni olarak ekleyip onayladığınızda temsilci bir sonraki ziyaretçiye doğrudan kaynaklı yanıt verir.",
          },
        ],
      },
      {
        slug: "yapay-zeka-guvenlik-sinirlari",
        title: "Fiyat, stok ve garanti güvenliği nasıl sağlanır?",
        summary:
          "Cael temsilcisinin uydurma bilgi vermesini engelleyen deterministik kurallar.",
        readTime: "2 dk okuma",
        intro:
          "Satış süreçlerinde yanlış fiyat, stok veya teslimat sözü vermek güven kaybettirir. Cael'de model bu konularda kendi başına karar vermez.",
        sections: [
          {
            heading: "Authoritative kaynak ilkesi",
            body: "Fiyat, iskonto, stok, randevu uygunluğu ve ödeme sonucu yalnızca onaylı kaynaklardan veya yetkili sunucu araçlarından gelir. Kaynakta olmayan bir indirim ya da garanti üretilmez.",
          },
        ],
      },
    ],
  },
  {
    id: "donusum",
    icon: "sparkles",
    title: "Potansiyel müşteri ve formlar",
    description:
      "Sohbet içi formlar, nitelendirme puanlaması, özetler, hafıza ve bağlantılar.",
    guides: [
      {
        slug: "sohbet-ici-formlar-ve-nitelendirme",
        title: "Sohbet içi formlar ve nitelendirme",
        summary:
          "Ziyaretçiden doğru bilgileri toplayıp satışa hazır adayları ayırın.",
        readTime: "3 dk okuma",
        intro:
          "Formlar sayesinde ziyaretçiyi başka bir sayfaya göndermeden sohbet içinde iletişim, bütçe, ihtiyaç veya randevu bilgilerini toplayabilirsiniz.",
        sections: [
          {
            heading: "Puanlama ve yönlendirme",
            body: "Toplanan yanıtlar deterministik kurallarla puanlanır ve her potansiyel müşteri için kısa bir özet oluşturulur. Satış ekibiniz Potansiyel müşteriler listesinden yüksek puanlı adayları filtreleyebilir.",
          },
        ],
      },
      {
        slug: "ozetler-ve-konusma-hafizasi",
        title: "Konuşma özetleri ve ziyaretçi hafızası",
        summary:
          "Uzun sohbetlerin özeti ve tekrar gelen ziyaretçilerin tanınması.",
        readTime: "2 dk okuma",
        intro:
          "Özetler ve hafıza ayarlarıyla her konuşmanın sonunda satış ekibinin hızla okuyabileceği bir özet üretilir; isteğe bağlı olarak tekrar gelen ziyaretçilerin önceki bağlamı hatırlanabilir.",
        sections: [
          {
            heading: "Kontrol sizde",
            body: "Konuşma özetleri, müşteri profili hafızası ve konuşmalar arası kişiselleştirme seçeneklerini temsilcinizin Ayarlar > Özetler ve hafıza bölümünden ayrı ayrı açıp kapatabilirsiniz.",
          },
        ],
      },
      {
        slug: "crm-takvim-ve-webhook-baglantilari",
        title: "CRM, takvim ve webhook bağlantıları",
        summary: "Müşteri adaylarını ve olayları mevcut araçlarınıza aktarın.",
        readTime: "2 dk okuma",
        intro:
          "Cael; genel CRM bağlantısı, takvim/randevu entegrasyonu ve webhook desteği sunar. Nitelendirilen müşteri adayları veya tamamlanan formlar dış sistemlerinize iletilebilir.",
        sections: [
          {
            heading: "Yetki ve güvenlik",
            body: "Bağlantı kayıtlarını yalnızca Sahip, Yönetici ve Satış rollerindeki üyeler görüntüleyebilir. Tüm dış çağrılar denetim kaydı ve güvenlik kontrolleriyle yürütülür.",
          },
        ],
      },
    ],
  },
  {
    id: "canli-sohbet",
    icon: "headset",
    title: "Canlı sohbet ve insana devir",
    description:
      "Konuşmayı ekibinize devredin, çalışma saatlerini ayarlayın ve sohbet kayıtlarını izleyin.",
    guides: [
      {
        slug: "insana-devir-ve-devralma",
        title: "İnsana devir ve canlı devralma nasıl çalışır?",
        summary:
          "Temsilci konuşmayı devraldığında yapay zeka susar, kontrol tamamen ekibinize geçer.",
        readTime: "3 dk okuma",
        intro:
          "Ziyaretçi her zaman bir insanla görüşme talebinde bulunabilir. Ayrıca temsilcinin yanıtlayamadığı ya da hassas konularda konuşma otomatik olarak ekibinize devredilir.",
        sections: [
          {
            heading: "Temsilci devralınca ne olur?",
            body: "Gelen kutusundan bir konuşmayı devraldığınız anda yapay zeka o konuşmada otomatik yanıt vermeyi durdurur. Ziyaretçiyle doğrudan yazışabilir, işiniz bittiğinde konuşmayı kapatabilirsiniz.",
          },
        ],
      },
      {
        slug: "canli-sohbet-saatleri-ve-gelen-kutusu",
        title: "Canlı sohbet çalışma saatleri ve gelen kutusu",
        summary:
          "Çevrimiçi/çevrimdışı mesajlar ve haftalık ekip müsaitlik programı.",
        readTime: "2 dk okuma",
        intro:
          "Ekibinizin hangi gün ve saatlerde canlı destek verebildiğini Canlı sohbet ayarlarından tanımlayabilirsiniz. Mesai saatleri dışında ziyaretçilere belirlediğiniz çevrimdışı mesaj gösterilir.",
        sections: [
          {
            heading: "Operatör profili",
            body: "Canlı sohbet sırasında ziyaretçilere ve ekibinize görünecek adınızı Hesap ayarları > Operatör profili bölümünden güncelleyebilirsiniz.",
          },
        ],
      },
      {
        slug: "sohbet-kayitlari-ve-analiz",
        title: "Sohbet kayıtları, etiketler ve analiz",
        summary: "Geçmiş konuşmaları süzme ve aylık performans takibi.",
        readTime: "2 dk okuma",
        intro:
          "Sohbet kayıtları sayfasında son 7, 30 veya 90 gündeki tüm konuşmaları inceleyebilirsiniz. Temsilciye devredilen, kaynak gösterilemeyen, olumlu/olumsuz değerlendirilen veya nitelikli müşteri içeren sohbetleri tek tıkla filtreleyebilirsiniz.",
        sections: [
          {
            heading: "Analiz ekranı",
            body: "Analiz sayfasında seçili ay için toplam sohbet, mesaj, değerlendirme, potansiyel müşteri puanlaması ve insan desteği istatistiklerini görebilirsiniz.",
          },
        ],
      },
    ],
  },
  {
    id: "hesap-guvenlik",
    icon: "shield",
    title: "Hesap, ekip ve güvenlik",
    description:
      "Ekip rolleri, şifre yenileme, iki adımlı doğrulama (2FA) ve KVKK veri yönetimi.",
    guides: [
      {
        slug: "ekip-rolleri-ve-davetler",
        title: "Ekip üyeleri, roller ve davet süreci",
        summary:
          "Sahip, Yönetici, Editör, Satış ve Görüntüleyici yetkileri arasındaki farklar.",
        readTime: "3 dk okuma",
        intro:
          "Çalışma alanınıza ekip arkadaşlarınızı e-posta davetiyle ekleyebilir ve her üye için yalnızca ihtiyacı olan yetkiyi verebilirsiniz.",
        sections: [
          {
            heading: "Roller ve kapsamları",
            body: "Yetkiler hem arayüzde hem de veritabanı (RLS) katmanında zorunlu kılınır.",
            steps: [
              "Sahip: Tüm ayarlar, ekip yönetimi, faturalandırma ve tehlikeli bölge işlemleri.",
              "Yönetici: Çalışma alanı ayarları, temsilci kurulumu, ekip davetleri ve gizlilik.",
              "Editör: Temsilci ayarları, görünüm, bilgi kaynakları ve formlar.",
              "Satış: Gelen kutusu, canlı sohbet devralma, potansiyel müşteriler ve bağlantılar.",
              "Görüntüleyici: Yalnızca okuma yetkisi; ayarları ve konuşmaları değiştiremez.",
            ],
          },
        ],
      },
      {
        slug: "sifre-ve-iki-adimli-dogrulama",
        title: "Şifre yenileme ve iki adımlı doğrulama (2FA)",
        summary: "Hesabınızı TOTP doğrulama uygulamasıyla koruma altına alın.",
        readTime: "3 dk okuma",
        intro:
          "Hesap ayarları üzerinden şifrenizi yenileyebilir ve Google Authenticator, 1Password veya Authy gibi bir uygulama ile iki adımlı doğrulamayı (TOTP) etkinleştirebilirsiniz.",
        sections: [
          {
            heading: "İki adımlı doğrulama nasıl etkinleştirilir?",
            body: "Kurulum işlemi yaklaşık 1 dakika sürer:",
            steps: [
              "Hesap ayarları > İki adımlı doğrulama bölümünü açın.",
              "İki adımlı doğrulamayı etkinleştir düğmesine tıklayın.",
              "Ekrandaki QR kodu doğrulama uygulamanızla tarayın (veya kurulum anahtarını elle girin).",
              "Uygulamanın ürettiği 6 haneli kodu girip onaylayın.",
            ],
          },
        ],
      },
      {
        slug: "kvkk-izin-ve-veri-saklama",
        title: "KVKK açık rıza, saklama süresi ve veri silme",
        summary:
          "Pazarlama izni kayıtları, konuşma saklama süreleri ve veri dışa aktarma.",
        readTime: "3 dk okuma",
        intro:
          "Cael'de pazarlama izni açık rıza olmadan verilmez; her izin kaydı amaç, metin sürümü, zaman damgası ve kaynak bilgisiyle saklanır.",
        sections: [
          {
            heading: "Saklama süresi ve silme",
            body: "Çalışma alanı sahipleri ve yöneticileri Gizlilik ve Tehlikeli bölge ayarlarından konuşma saklama süresini belirleyebilir, KVKK veri dışa aktarma veya silme taleplerini yönetebilir.",
          },
        ],
      },
    ],
  },
];

export function findHelpGuide(slug: string): {
  category: HelpCategory;
  guide: HelpGuide;
} | null {
  for (const category of helpCategories) {
    const guide = category.guides.find((item) => item.slug === slug);
    if (guide) return { category, guide };
  }
  return null;
}

export function allHelpGuideSlugs(): string[] {
  return helpCategories.flatMap((category) =>
    category.guides.map((guide) => guide.slug),
  );
}
