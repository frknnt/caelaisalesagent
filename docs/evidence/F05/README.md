# F05 · Test planlarının katalogdan çıkarılması

16 Aralık 2026

## Yerel doğrulama

Yükseltme öncesinde `public_plan_catalog()` içinde bir test planı vardı.
`e2e_ozel` kaydının görünürlüğü `public` idi. Yönetim testi bu planı yayınlıyor
ve ancak test sonunda tekrar gizliyordu.

`supabase migration up` yerel geliştirme veritabanında yalnızca
`20261216170000_f05_test_plan_visibility.sql` dosyasını uyguladı. Aynı sorgu
yükseltme sonrasında sıfır döndürdü. Plan satırı saklandı, görünürlüğü `hidden`,
önerilen bayrağı `false` oldu.

```sql
select count(*)
from jsonb_array_elements(public.public_plan_catalog()->'plans') p
where p->>'id' ~ '^(e2e_|race_)';
```

## Testler

- `supabase test db supabase/tests/database/test_plan_visibility_test.sql`
  güncellenen yerel veritabanında 6/6 geçti. Gizli plan oluşturma, herkese açık
  ekleme ve güncelleme reddi, benzer adlara izin verilmesi ve katalog çıktısı
  kontrol edildi.
- Ayrı bir boş veritabanında tüm migration zinciri uygulandı. `supabase test db`
  1701/1702 geçti. Tek hata `privacy_data_rights_test.sql` içindeki 10. testte
  `knowledge_corrections` tablosunun envanterde bulunmamasıydı.
- `npm run ops:migration-check` yeni migration için geçti.
- `vitest run tests/unit/billing-catalog.test.ts tests/component/plan-pricing.test.tsx`
  40/40 geçti. Katalog okuyucusu eski verileri de filtreliyor.

- Katalog senaryosu, oturum hazırlığı ve smoke testleri Playwright ile 8/8
  geçti. Yönetim formu test planını reddetti. İzole veritabanındaki normal örnek
  plan iki sayfada da göründü. [Mobil fiyatlar](f05-pricing-375.png) ve
  [masaüstü müşteri paneli](f05-plans-1440.png) test verisi içerir.
- Her iki Next.js derlemesi, lint, typecheck ve Vitest (1147/1147) geçti. Genel
  `npm run check` F05 dışındaki 32 dosyanın biçim kontrolünde durdu.

## Kapsam ve geri alma

Kural, planın kısa adının başındaki `e2e_` ve `race_` öneklerine uygulanır.
Fiyatlar, haklar ve abonelikler değişmez. Yeni bir migration ile
`billing_plans_test_visibility` kısıtı kaldırılabilir. Uygulamadaki
`isTestPlanId` kontrolleri de geri alınır. Eski test planları otomatik olarak
tekrar yayınlanmaz. Üretime dağıtım yapılmadı.

## Commit doğrulaması

16 Aralık 2026. Migration `20261216170000` adına taşındı; F08 yeniden deneme
migration'ından (`20261216163500`) sonra uygulanır. Temiz HEAD kopyasında
(c76c72c ve yalnız F05/F06 dosyaları) ayrı bir Supabase yığını kullanıldı:

- Yükseltme yolu: HEAD şemasına `supabase migration up` ile F05/F06 uygulandı,
  pgTAP 1644/1644. Sıfır DB (`supabase db reset`) 1653/1653. Test önekli yayın
  sayısı 0.
- Playwright (`admin-panel`, `reply-credits`, `billing`) 11/13. Test planı yayın
  reddi, Ekip Plus kartında 2.400 kredi ve E2E Özel'in görünmemesi 375 ve 1440
  px'te geçti. Kalan iki hata HEAD'in eski `billing.spec.ts` başlığıdır
  ("Billing controls"), F05 dışı. Ekran görüntüleri bu çalıştırmadan alındı.
- `tsc`, ESLint temiz. Vitest 1058/1059; tek hata HEAD'deki `app-nav` testi.
