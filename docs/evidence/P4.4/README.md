# P4.4 kanıtı - production readiness

Durum: **BLOCKED**. Yerel hazırlık ve otomatik kontroller production bitiş
kanıtı değildir.

## Yerel kanıt

- `tests/unit/production-operations.test.ts`: ortam izolasyonu, SLO, incident,
  migration güvenliği ve gerçek kanıt gate'i.
- `npm run test:operations`: emergency stop ve widget rate-limit davranışını
  mevcut agent/widget testleriyle birlikte doğrular.
- Sıfır DB reset + 33 pgTAP dosyası / 1050 assertion PASS.
- Existing DB upgrade: bekleyen P4.3 append-only migration `migration up` ile
  uygulandı; P4.4 schema migration eklemedi.
- Logical restore: data fingerprint eşleşti (43 migration, 8 auth user, 2 org, 2
  site, 10 audit, 81 public table, 116 function, 92 policy), fakat tam pgTAP
  managed Storage/PGMQ ve bazı ACL/default-privilege farklarında FAIL oldu. Bu
  yüzden restore drill **başarılı sayılmadı**; fingerprint aracı ACL/policy/
  Storage/queue farklarını da zorunlu kontrol edecek şekilde sertleştirildi.
- Emergency stop + rate limit: `npm run test:operations` 98/98 PASS; DB rate
  limit allow/deny testleri 1050 assertion içindeki `widget_runtime_test.sql`
  ile PASS. Local incident timeline PASS; production incident kanıtı değildir.
- Local load: production build `/api/health`, 500 request / 25 concurrency, 500x
  HTTP 200, p95 72 ms PASS. İlk koşu eksik Supabase origin nedeniyle 500x 503
  döndürerek preflight'ın fail-closed olduğunu ayrıca gösterdi.
- Root `CAEL_NEXT_DIST_DIR=.next-check npm run check`: sandbox loopback turu
  709/710'da EACCES; değişikliksiz izinli rerun 53 dosya / 710 test + build
  PASS.
- Tam E2E: 227 testten 213 PASS, 10 FAIL, 4 SKIP. P4.4 dışı mevcut
  analytics-focus, privacy a11y, P2.2/P2.3 ve P1.4 conversation regresyonları;
  ayrıca mobile widget shown p95 1003 ms ile 1000 ms bütçesini 3 ms aştı.
- `npm run test:failure-proof -- --e2e`: intentional unit ve browser failure,
  JUnit, screenshot ve trace kanıtı PASS.

## Eksik gerçek kanıt

- Production deploy ID + artifact checksum + smoke sonucu.
- Production veri geri yükleme ID + veri/Storage checksum sonucu.
- Gerçek incident exercise ID + timeline/status/audit/postmortem sahibi.
- Hosted staging/production hesap ve secret ayrımının iki kişi doğrulaması.

Bu maddeler açık kullanıcı talimatı olmadan çalıştırılmaz ve uydurulmaz.

Geçici `p44-restore-stack` backup korunarak durduruldu. İlk ham dump denemesinin
ana local container içinde oluşturduğu `cael_restore_drill_p44` database'i,
destructive silme onayı olmadığı için bırakıldı; production verisi değildir.
