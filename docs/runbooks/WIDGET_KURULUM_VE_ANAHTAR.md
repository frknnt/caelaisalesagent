# Widget kurulumu, anahtar rotasyonu ve olay adımları

Kararlar ve tehdit modeli:
[`ADR-20261124-widget-embed-domain-kilidi-ve-public-session.md`](../decisions/ADR-20261124-widget-embed-domain-kilidi-ve-public-session.md).
Alan adı doğrulama ekranı yoktur (P1.6 / P3.5). Canlı anahtar yenileme ve widget
durumu **Test ve yayın** sayfasındadır (F07). Aşağıdaki çağrılar giriş yapmış
kullanıcının kendi oturumuyla yapılır; service role anahtarı elle kullanılmaz.

## Sunucu ayarı

| Değişken                  | Değer                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `APP_BASE_URL`            | Uygulamanın public origin'i (HTTPS). Token issuer'ıdır.                                          |
| `WIDGET_TOKEN_SECRETS`    | `kid:base64url` listesi, yenisi önce, virgülle. Her biri en az 32 bayt.                          |
| `WIDGET_CLIENT_IP_HEADER` | Platformun **ezdiği** istemci IP başlığı (ör. `x-real-ip`). İstemcinin yazabildiği başlık olmaz. |

Yeni gizli değer üretmek:

```powershell
node -e "console.log('k1:' + require('node:crypto').randomBytes(32).toString('base64url'))"
```

Değer yalnız sunucu ortam değişkenine yazılır; repoya, loga veya sohbete
yazılmaz. Eksik veya geçersizse widget uçları 503 döner, müşteri sayfasında
hiçbir şey görünmez.

## Bir siteyi açmak

1. **Domain ekle** (owner, admin veya editor): `domains` satırı; yalnız
   `organization_id`, `site_id`, `hostname`, `is_primary` yazılabilir.
2. **DNS kaydı**: satırın `verification_token` değeriyle
   `_cael-challenge.<hostname>` TXT = `cael-site-verification=<token>`.
3. **Doğrula** (owner, admin): `POST /api/domains/<domainId>/verification`.
   `422 DOMAIN_CHALLENGE_NOT_FOUND` = kayıt henüz görünmüyor.
   `409 DOMAIN_ALREADY_VERIFIED` = ad başka bir sitede doğrulanmış; destek
   konusu.
4. **Anahtar üret** (owner, admin):
   `rpc('create_site_key', { p_site_id, p_environment: 'production' })`.
5. **Müşteri sayfasına ekle**:

```html
<script
  async
  crossorigin="anonymous"
  src="https://APP_ORIGIN/widget/v1/loader.js"
  data-site-key="cael_pk_..."
></script>
```

`crossorigin="anonymous"` aynı bağlantının yeniden kullanılmasını sağlar.
Sitenin CSP'si varsa `script-src`, `connect-src` ve `frame-src` içine
`https://APP_ORIGIN` eklenir.

`www` ayrı bir hosttur. Bütün birinci seviye alt adlar için (owner, admin):
`POST /api/domains/<domainId>/subdomains` gövde `{"allow": true}`. Public suffix
(`vercel.app`, `com.tr`, ...) reddedilir.

## Preview

Varsayılan kapalıdır. Owner/admin:

1. `rpc('add_preview_domain', { p_site_id, p_hostname, p_expires_at })` — tam
   ad, en fazla 30 gün.
2. `rpc('create_site_key', { p_site_id, p_environment: 'preview', p_expires_at })`.

Preview anahtarı yalnız preview hostlarında, production anahtarı yalnız
production hostlarında çalışır. Yerelde `http://<ad>.localhost:<port>` yalnız
uygulamanın kendisi loopback'teyken kabul edilir.

## Rotasyon

- **Site anahtarı**: **Test ve yayın** → uyarıdaki **Yeni canlı anahtar
  oluştur** (owner, admin; editor ve altı düğmeyi görmez, veritabanı da
  reddeder) veya `rpc('create_site_key', ...)` → siteyi yeni kodla güncelle →
  `rpc('revoke_site_key', { p_key_id })`. İptal, açık oturumları da kapatır.
  Yenileme eski anahtarları iptal etmez; sitede beşten fazla etkin canlı anahtar
  olamaz.
- **İmza anahtarı**: `k2:...,k1:...` → deploy → 30 dakika bekle (en uzun oturum)
  → `k1` çıkar → deploy.

## Widget açılmıyor (F07)

Ziyaretçi sayfası her reddi aynı genel `403 WIDGET_DENIED` ile alır; ayrıntı
dışarı verilmez ve sayfada betik hatası oluşmaz. Tanınan bir anahtarın reddi
`widget_denial_counts` tablosunda site, neden ve saat başına sayılır: alan adı,
anahtar, IP veya ziyaretçi bilgisi tutulmaz, yedi günden eski satırlar silinir.
Nedenler: `revoked_key`, `expired_key`, `domain_not_allowed`, `site_inactive`.
Bilinmeyen anahtar hiçbir siteye yazılmaz.

Owner ve admin **Genel bakış** ile **Test ve yayın** sayfasında görür:

| Durum                                                         | Uyarı   | Adım                                          |
| ------------------------------------------------------------- | ------- | --------------------------------------------- |
| Son 24 saatte en yeni canlı anahtardan sonra iptal/süre reddi | Kırmızı | Yeni anahtar oluştur, sitedeki kodu yenile    |
| Etkin anahtar için doğrulanmış veya açık önizleme alanı yok   | Kırmızı | Alan adını ekle ve doğrula                    |
| Etkin anahtar yok                                             | Kırmızı | Yeni canlı anahtar oluştur                    |
| Yalnız izinsiz alan adı reddi                                 | Sarı    | Alan adlarını ve kodun kopyalarını kontrol et |

Yenilemeden sonra eski kodlu sayfa yeniden istek atarsa uyarı tekrar kırmızı
olur. Sayaçlar destek için service role ile okunup silinebilir; yazılamaz.

## Pazarlama sitesinde 403

Kuruluş sahibi veya yöneticisi, **Test ve yayın** sayfasında ilgili siteyi
seçer. Sunucudaki `CAEL_WIDGET_SITE_KEY` o sitenin iptal edilmiş veya süresi
dolmuş canlı anahtarıysa kırmızı uyarı görünür. Başka bir etkin anahtarın
bulunması bu uyarıyı kapatmaz. Müşteri sitesinin kodu dışarıdan okunamaz.
Tanımlı anahtarla eşleşme yoksa yalnızca hiçbir etkin canlı anahtar kalmadığında
son canlı kaydın durumu gösterilir.

Yerel geliştirmede örnek kuruluş A için `node scripts/dev-widget-key.mjs`
komutunu sadece ilk kurulum veya rotasyon için kullanın. Üretilen satırla
`.env.local` içindeki ilgili değeri değiştirin. Sunucu ayarları yeniden
yüklendiğinde `http://cael.localhost:3000` üzerinden kontrol edin.
`localhost:3000` ayrı bir hosttur. İzin verilmeyen hostlarda widget'ın
açılmaması beklenir. DNS ve CORS kurallarını gevşetmeyin.

## Olay adımları

| Olay                             | Adım                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| Anahtar başka yerde kullanılıyor | Domain kilidi tarayıcıda zaten kapatır. Tarayıcı dışı yük varsa anahtarı iptal et           |
| İmza anahtarı sızdı              | `WIDGET_TOKEN_SECRETS` değerini tamamen değiştir: bütün token'lar anında geçersiz           |
| Bir site kötüye kullanılıyor     | `sites.is_active = false`: widget o sitede bir sonraki istekte kapanır                      |
| Domain el değiştirdi             | Satırı sil; oturumlar bir sonraki istekte kapanır                                           |
| Loader bozuk yayınlandı          | Geri al; müşteri tarayıcıları en geç 5 dakika + 1 saat (stale-while-revalidate) içinde alır |
| Widget hiçbir yerde görünmüyor   | Log'da `widget.misconfigured` ve `problem` alanı; sonra `widget.bootstrap_denied` `reason`  |

Log'larda anahtar, host, IP veya token yoktur; `requestId` ile eşleştirilir.
Retention: `select * from public.purge_widget_runtime()` (service role); henüz
zamanlanmadı (P3.4).

## Sayfa baglami ve proaktif tetikleyiciler (P2.4)

`widget_triggers` satirlari owner/admin/editor tarafindan siteye bagli
olusturulur. Kural bir yayinlanmis `conversion_schema_id` ve/veya P2.5'in daha
sonra isleyecegi `result_template_key` tasir. `page`, `dwell`, `scroll`,
`return_visit`, `exit_intent`; priority, frequency window/cap ve IANA time zone
quiet-hours alanlari desteklenir.

Loader URL path, sayfa basligi, referrer hostname ve routing icin gerekli uc UTM
degerini kendisi okur. UTM term/content, query'nin geri kalani ve fragment
alinmaz. Kampanya/custom baglam ve consent CMP'den global bir Cael nesnesi
olusturmadan gonderilir:

```js
window.dispatchEvent(
  new CustomEvent("cael:context", {
    detail: {
      campaign: "partner-launch",
      context: { segment: "enterprise", plan: "growth" },
      consent: true,
    },
  }),
);
```

Olay widget launcher'i gorundukten sonra yollanir; SPA route degisimlerini
loader ayrica izler. Ilk script yuklenirken CMP karari zaten biliniyorsa script
etiketine `data-context-consent="true"` eklenebilir. Consent yok/reddedilmis ise
yalniz ayni sekmede frequency cap tutulur ve return-visit tetiklenmez. Kisisel
veri anahtarlari/degerleri, tam URL ve custom context veritabanina yazilmaz.

## Instant Result (P2.5)

Trigger'in `result_template_key` degeri ayni site icin yayinlanmis bir Instant
Result template anahtari olmalidir. Trigger ayni zamanda yayinlanmis conversion
schema'yi acar; form tamamlandiginda sonuc exact session ve template version'a
baglanarak hemen gorunur. Template draft'i veya baska siteye ait anahtar sonuc
uretemez.

Download script icermeyen HTML dosyasi verir. Share yedi gunluk opaque link
olusturur. Email adresi ve acik transactional consent browser'da alinir; DB'ye
adres yerine hash ile purpose/text version/timestamp/source yazilir ve
kullanicinin e-posta istemcisinde private link taslagi acilir. Bu onay pazarlama
izni degildir. Ayrintili yayin/olay adimlari `INSTANT_RESULTS.md` icindedir.

## Konuşma ve demo (P1.4)

Karar:
[`ADR-20261126-widget-konusma-ve-session-hafizasi.md`](../decisions/ADR-20261126-widget-konusma-ve-session-hafizasi.md).

1. Panelde **Knowledge** ekranından kaynak ekleyin, işlenmesini bekleyin ve
   **Approve** deyin. Onaysız, eski veya kapalı kaynak cevapta kullanılmaz.
2. Sitenize loader script'ini ekleyin (yukarıdaki adımlar).
3. Demo için sunucuda `LLM_PROVIDER=demo`, `LLM_MODEL=demo-1`,
   `LLM_PRICING_VERSION=demo-free` ve üç `LLM_PRICE_*` değerini `0` yapın. Demo
   sağlayıcı ücretsizdir, ağa çıkmaz ve yalnız onaylı kaynak metnini döndürür.
   Embedding sağlayıcısı (`EMBEDDING_PROVIDER_*`) yoksa agent "kaynaklara şu an
   erişemiyorum" der ve insana yönlendirir; uydurmaz.
4. Ziyaretçi soru sorar; cevap akarak gelir, altında kaynak adı görünür. Konuşma
   `messages`/`conversations` tablolarında, organizasyon üyelerine açıktır.

Olaylar:

- **Cevaplar handoff metni:** sağlayıcı kayıtlı değil, fiyat eksik, günlük bütçe
  bitti veya `LLM_EMERGENCY_STOP` açık. Logda `agent.handoff` /
  `agent.misconfigured`.
- **Acil durdurma:** `LLM_EMERGENCY_STOP=on`. Widget açık kalır, cevaplar sabit
  güvenli metin olur.
- **Spam:** limitler SQL'dedir (oturum 12/dk, site 600/dk, konuşma 100 mesaj).
  Kötüye kullanılan anahtarı iptal edin (`revoke_site_key`).
