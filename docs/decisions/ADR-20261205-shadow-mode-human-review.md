# ADR: Shadow mod ve insan duzeltme dongusu

- Tarih: 2026-12-05
- Durum: Kabul edildi
- Kapsam: P4.1

## Baglam

Pilot oncesinde agent yanitlarini gercek ziyaretciye gostermeden degerlendirmek,
insanin taslagi oldugu gibi gondermesi, duzelterek gondermesi veya reddetmesi ve
bu kararlarin tenant-safe bir kanit zincirinde tutulmasi gerekir. Ayni akista
yan etkili tool cagrilari insan karari olmadan calisamaz.

## Karar

1. Site agent'i `off`, `shadow` veya `automatic` modundadir. Mod veritabaninda
   site kapsamli ve authoritative tutulur.
2. `off` ve `shadow` gecisleri editor ve ustu rollere aciktir. Musteriye
   kendiliginden mesaj gonderebilen `automatic` gecisi yalniz owner/admin
   tarafindan, kontrollu gerekce ve audit kaydi ile yapilir.
3. `shadow` modda agent sonucu ziyaretci mesajina tamamlanmaz ve stream edilmez.
   Taslak, kaynaklar, prompt surumu ve dry-run tool teklifleri `shadow_reviews`
   kaydina yazilir.
4. Insan karari `send`, `edit_send` veya `reject` olur. Karar tek RPC'de, satir
   kilidi altinda ve idempotent uygulanir. Duzenleme farki sunucuda hesaplanir;
   taslak, final, fark, gerekce, karar veren ve zaman damgasi korunur.
5. Widget agent dongusu yan etkili tool'lari calistirmaz. Tool girdisi ve
   idempotency anahtari deterministik bir `dry_run` teklifine donusur. P4.1 yeni
   bir side-effect executor eklemez; ilerideki bir executor ayri, acik insan
   onayi ve audit kaniti olmadan bu teklifleri calistiramaz.
6. Ziyaretci sorgulari bekleyen veya reddedilen shadow taslagini goremez. Yalniz
   onayla tamamlanan mesaj gorunur olur.
7. Pilot raporu kabul, duzenleme ve red oranlarini ayni gercek kayitlardan
   hesaplar. `sample_ready` ancak en az 100 karara bagli gercek pilot
   konusmasinda acilir; sentetik fixture bu bitis kriterinin kaniti sayilmaz.

## Alternatifler

- Taslagi normal mesaj olarak yazip UI'da gizlemek: Farkli okuma yollarinda
  sizma riski nedeniyle reddedildi.
- Modu yalniz uygulama config'inde tutmak: Tenant/RBAC/audit guvenceleri zayif
  kaldigi icin reddedildi.
- Tool'u calistirip sonucu onaya sunmak: Onaydan once geri alinamayan yan etki
  uretebildigi icin reddedildi.

## Sonuclar ve riskler

- Shadow mod dis mesaj ve tool yan etkisi bakimindan fail-closed calisir.
- Otomatik moda gecis operasyonel olarak daha surtunmelidir; bu bilincli bir
  guvenlik kapisidir.
- P4.1 sonunda tool teklifleri yalniz kanittir. Onayli tool execution ayri bir
  kapsam ve yeniden idempotency/permission tasarimi gerektirir.
- Gercek 100+ pilot karar birikmeden P4.1 `DONE` olamaz.

## Geri alma

Uygulama ve UI normal kod geri alimiyla kapatilabilir. Paylasilan veritabanina
uygulanmis migration degistirilmez; yeni append-only migration ile RPC
grant'leri geri cekilir ve tum siteler `off` moda alinabilir. Shadow karar ve
audit kayitlari silinmez.
