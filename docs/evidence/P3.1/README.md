# P3.1 kanıtı

## Kapsam

Agency -> client organization -> site hiyerarşisi; bağımsız template clone;
agency/client/site brand inheritance; private white-label asset; mevcut custom
domain doğrulama modeli; client approver/read-only; tenant-scoped
connector/Vault secret; portfolio dashboard.

## Sonuçlar

- Odaklı Vitest: 2 dosya, 6/6 PASS.
- Sıfır DB: 35 migration + güncel seed PASS.
- Tam pgTAP: 26 dosya, 726/726 PASS; P3.1 41/41.
- DB types temiz P3.1 şemasıyla exact; security advisor `No issues found`.
- Gerçek Chrome: P3.1 + sign-in + smoke 7/7 PASS. 375/1440 px, axe, klavye,
  loading/empty/error bileşenleri ve gerçek clone kanıtlandı.
- İlk birleşik smoke turunda bir test yalnız Playwright context teardown
  timeout'u verdi; aynı smoke dosyası değişikliksiz 4/4, son birleşik tur 7/7
  geçti.
- Final `CAEL_NEXT_DIST_DIR=.next-check npm run check`: format, ESLint,
  typecheck, 45 dosya / 620 Vitest ve production build PASS. İlk kısıtlı turdaki
  loopback `EACCES`, normal yerel izinli final turda network-guard 6/6 geçerek
  ayrıştırıldı.

## İzolasyon kanıtı

P3.1 pgTAP; agency-only ikinci client allow, başka agency/client deny, client
read-only çapraz organization/domain/connector deny, approver/read-only karar
ayrımı, clone version/snapshot ayrımı, brand inheritance, yanlış asset prefix
deny, private Storage allow/deny ve Vault decrypted secret browser deny
kontrollerini kapsar. Connector secret yalnız service-role runtime portundan
çözülür.

## Görsel kanıt

- `screenshots/portfolio-375.png`
- `screenshots/portfolio-1440.png`

## Denenemeyenler

Hosted Supabase, production custom DNS/TLS doğrulaması, production deploy,
gerçek harici connector, Safari/Firefox, fiziksel cihaz ve fiziksel ekran
okuyucu denenmedi. Ücretli API kullanılmadı. Dört disposable test stack'i
durduruldu; `--no-backup` temizliği destructive işlem yasağı nedeniyle yapılmadı
ve yerel backup/ignored `tmp/p31-*` çalışma dizinleri korundu.

## Kurulum süresi kanıtı

Template clone tek transaction ve tek panel formudur; gerçek Chrome clone
senaryosu saniyeler içinde tamamlandı. Operasyon runbook'u
domain/brand/connector/onay dahil <4 saatlik kontrollü akışı tanımlar; gerçek
müşteri/DNS hesabı olmadığı için uçtan uca duvar saati saha ölçümü P4.3'e kalır.
