# ADR-20261202: Sayfa baglami ve proaktif tetikleyiciler

- Durum: Kabul edildi
- Task: P2.4
- Tarih: 2026-12-02

## Baglam

Widget, musteri sayfasinin URL, baslik, referrer ve kampanya baglamina gore
dogru CTA/formu acmalidir. Host sayfa ve query string guvenilir degildir; ayrica
frequency cap icin kalici tarayici depolamasi consent olmadan kullanilamaz. P2.5
result template renderer'i henuz yoktur, ancak P2.4 mapping sozlesmesini
simdiden sabitlemelidir.

## Karar

1. Loader `pathname`, maskelenmis/bounded `title`, referrer hostname ve yalniz
   `utm_source`, `utm_medium`, `utm_campaign` degerlerini okur. Query string,
   fragment, `utm_term` ve `utm_content` hicbir zaman context'e girmez.
2. Host entegrasyonu global API olusturmaz. Kampanya ve en fazla sekiz bounded
   custom deger,
   `window.dispatchEvent(new CustomEvent("cael:context", { detail: { campaign, context, consent } }))`
   ile verilir. Kisisel veri anahtar ve degerleri istemci ve sunucuda yeniden
   elenir.
3. Loader, page/dwell/scroll/return-visit/exit-intent kurallarini priority ile
   degerlendirir. Dismiss butunu 24 saat susturur; kurala ait pencere/cap ve tum
   kurallar arasinda 60 saniyelik ortak bosluk vardir. Quiet hours sitenin IANA
   time zone'una gore fail-closed calisir.
4. Consent yoksa sayaclar yalniz `sessionStorage`'dadir. Acik `consent: true`
   veya `data-context-consent="true"` olmadikca `localStorage` okunmaz/yazilmaz;
   red/geri cekme local kaydi siler. Return-visit yalniz kalici consent ile
   calisir. Kayit yalniz sayac/zaman/rule UUID tasir, visitor kimligi tasimaz.
5. SPA `pushState`, `replaceState` ve `popstate` sonrasi context yeniden okunur;
   eski onerinin hedefi kullanilmaz. Loader global isim eklemez.
6. Trigger ve mapping sunucunun siteye ait kaydidir. Istemcinin trigger UUID'si
   ancak temizlenmis context o kuralla eslesirse kabul edilir. Composite FK ve
   service-only RPC baska tenant/site formunun secilmesini engeller.
7. Session'da yalniz path, maskelenmis title, referrer host, UTM sluglari ve
   campaign slug'i tutulur. Custom context ve tam URL tutulmaz. P2.5 icin
   `result_template_key` cevap sozlesmesinde vardir; renderer bu task'a
   cekilmez.

## Sonuclar ve riskler

- UTM bir kimlik veya yetki kaniti degildir; yalniz ayni sitenin yayinlanmis
  mapping'leri arasinda deterministik secim yapar.
- Host CMP consent'i sonradan acarsa `cael:context` olayini tekrar yollar.
- Script/CMP sirasi nedeniyle olay widget mount olduktan sonra yollanmalidir;
  `data-context-consent` ilk yukte consent'i bilinen siteler icin vardir.
- Geri alma: loader tetikleyicileri ve context route'u normal kod geri alimiyla
  kaldirilir; uygulanmis migration degistirilmez, yeni append-only migration ile
  RPC grant'i ve trigger tablosu kapatilir.
