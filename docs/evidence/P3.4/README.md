# P3.4 kanıtı

## Kapsam

KVKK erişim/dışa aktarma ve silme talepleri; sürümlü izinlerin (amaç, metin
sürümü, zaman, kaynak) consent ledger'ı; tenant'a özgü retention politikası ve
idempotent günlük anonimleştirme/silme işi; imzalı, süreli ve sayılı dışa
aktarma bağlantısı; Vault'taki secret'ları ve audit log'u bozmayan, süreli ve
denetimli destek erişimi; herkese açık `/kvkk` ve `/ai-disclosure` sayfaları
("avukat kontrolü bekleyen taslak", `noindex`).

## Sonuçlar

- `CAEL_NEXT_DIST_DIR=.next-check npm run check`: format, lint, typecheck, 49
  dosya / 650 Vitest ve build PASS.
- Sıfır DB (geçici 6552x stack'i): bütün migration'lar ve seed PASS. 29 pgTAP
  dosyası / 938 assertion PASS (P3.4: 116/116). DB tipleri birebir eşleşiyor.
  Security ve performance advisor temiz.
- P3.4 E2E ve smoke (son koddan production build): 12/12 PASS.

## Zorunlu testlerin karşılığı

| Test                                     | Kanıt                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Silme her kimlik ve kanal kaydını kapsar | pgTAP: e-posta ve telefonla eşleşen ziyaretçi, widget session, konuşma, mesaj, not, form, alan, completion event, sonuç, paylaşım, teslim, qualification, route, connector job/run/link/randevu silme sonrası 0. Analitik anonim kalır ve oturum içi yolculuk tek kimlikte kalır. Başka ziyaretçi ve tenant B dokunulmaz. E2E: UI'dan silme sonrası ziyaretçi, konuşma ve mesaj yok. |
| Retention job idempotent                 | pgTAP: aynı run key ikinci çağrıda `replayed`, üçüncü run sıfır silme, tenant B verisi korunur, gelecek kesim ve geçersiz anahtar reddedilir. E2E: worker endpoint token'sız 404, aynı gün ikinci çağrı `replayed`.                                                                                                                                                                  |
| Storage RLS                              | pgTAP: bütün bucket'lar private. `conversion-uploads` için owner ve anon 0 nesne görür, insert reddedilir. Talep kapsamında dosya kaldıkça veritabanı silmesi `storage_objects_remaining` ile reddedilir (fail closed). Unit: Storage hatasında DB silmesi çağrılmaz.                                                                                                                |
| Log'da secret/PII taraması               | Unit: `app`, `lib`, `components` içinde `lib/observability` dışında `console.*` yok (yalnız digest loglayan inbox sınırı hariç). Gizlilik katmanı log yazmaz. pgTAP: audit metadata iletişim bilgisi içermez, secret sütun taraması geçer. E2E: `test-results/server/harness.log` içinde test e-postası, telefon, indirme token'ı ve worker token'ı yok.                             |

## Ek allow/deny kanıtı

- pgTAP: viewer, başka tenant ve grant'siz destek reddedilir. `token_hash`
  authenticated ve service role'e okunamaz (E2E'de 42501). 7 günü aşan bağlantı,
  bilinmeyen token, indirme sınırı ve iptal edilmiş bağlantı reddedilir. Her
  indirme ve her destek okuması audit'e yazılır.
- E2E: viewer `/app/privacy` sayfasında yalnız rol uyarısını görür. Boş çalışma
  alanında boş durumlar görünür. Hatalı iletişim bilgisi ve yanlış silme onayı
  hata mesajı verir. Gönderim sırasında buton beklemede ve devre dışıdır. Klavye
  ile doğrulama yapılır. 375 ve 1440 px'te axe temiz ve yatay taşma yok.

## Ekranlar

`screenshots/`: `privacy-empty-{375,1440}.png`, `privacy-erasure-375.png`,
`privacy-export-1440.png` (indirme bağlantısı maskeli), `kvkk-{375,1440}.png`,
`ai-disclosure-{375,1440}.png`. Ekranlar çalışma ağacındaki commit edilmemiş
pazarlama redesign başlık/altbilgisiyle birlikte alındı.

## Denenemeyen

Hosted Supabase ve storage-api (yerel ve CI stack'inde kapalı). Gerçek dosyalı
Storage silmesi bu yüzden unit test ve pgTAP fail-closed kontrolüyle kanıtlandı.
Production zamanlayıcısı, gerçek CRM işleyen bildirimi, Safari/Firefox ve
fiziksel ekran okuyucu da denenmedi. Hukuki metinler avukat onayı bekliyor.
