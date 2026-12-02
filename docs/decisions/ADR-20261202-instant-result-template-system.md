# ADR-20261202: Instant Result template sistemi

## Baglam

P2.4 bir sayfa/kampanya kuralini bounded `result_template_key` ile esliyor. P2.5
bu anahtari, kisisel veri toplamayi zorunlu kilmadan veya modelin fiyat, stok,
sonuc ya da profesyonel tavsiye uydurmasina izin vermeden, session'a bagli mikro
ciktiya cevirmelidir. Sonuc download, paylasim ve kullanicinin kontrol ettigi
e-posta akisini desteklemelidir.

## Karar

1. `result_templates` aggregate'i ve immutable `result_template_versions`
   kullanilir. Draft yalniz owner/admin/editor tarafindan kaydedilir; ayri
   publish RPC'si olmadan runtime'a cikmaz.
2. Template tanimi input allowlist'i, sabit sirali section'lar, vertical ve
   disclaimer tasir. Ilk pack `agency-readiness`, `manufacturer-fit` ve
   `education-path` anahtarlaridir.
3. Runtime yalniz template allowlist'indeki scalar degerleri alir; e-posta,
   telefon, ad/adres/kimlik benzeri anahtar veya degerleri sonuc snapshot'ina
   yazmaz. Eksik deger tahmin edilmez, assumption olarak gorunur tutulur.
4. Section yapisi deterministiktir. AI narrative bir porttur; timeout, refusal,
   riskli iddia veya provider yoklugunda ayni section'lari koruyan sabit guvenli
   narrative kullanilir. Saglik/hukuk/finans alanindaki kisisellestirilmis
   profesyonel iddialar cikti olusmadan engellenir.
5. Her `instant_results` satiri bir `conversion_session`, published template ve
   exact template version'a composite FK ile baglidir. `(session, template)`
   tekildir; tekrar cagrisi immutable ilk sonucu dondurur.
6. Download, script icermeyen CSP-korumali HTML artefact'idir. Share token'i 32
   random byte'tir; DB'de yalniz SHA-256 hash'i, yedi gunluk son kullanma ve
   iptal alani tutulur. Public share sayfasi session kimligini serialize etmez.
7. E-posta aksiyonu adresi DB'de tutmaz. Acik transactional consent
   (purpose/text version/timestamp/source) ve recipient hash'i kaydedilir;
   kullanicinin yerel e-posta istemcisinde, sureli private link iceren taslak
   acilir. Bu aksiyon pazarlama consent'i sayilmaz ve harici saglayici/secret
   gerektirmez.
8. Public browser dogrudan P2.5 tablolarina yazamaz. Uretim service-only RPC,
   yonetim explicit-grant + RLS + role-check RPC'leri uzerindendir.

## Sonuclar ve riskler

- P2.4 context yaniti result anahtarini form URL'sine tasir; form tamamlaninca
  sonuc hemen uretilir. Result'siz mevcut formlar degismez.
- Gercek model kalitesi bu task'in kaniti degildir; demo agsiz deterministik
  fallback'i kullanir. Sonraki bir provider yalniz narrative portuna eklenir ve
  mevcut budget/emergency-stop/metric kapilarini kullanmak zorundadir.
- `mailto:` teslimati kullaniciyi gonderen konumunda tutar. Sunucu tarafli
  transactional e-posta saglayicisi eklenirse ayri server-only connector,
  retry/dead-letter ve dis secret onayi gerekir; P2.7 connector kapsamina
  cekilmez.
- Geri alma: API/UI normal kod geri alimiyla kapatilir. Uygulanmis migration
  degistirilmez; yeni append-only migration ile RPC grant'leri geri cekilir ve
  yeni result/share/delivery olusumu durdurulur.
