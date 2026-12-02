# ADR-20261202: Deterministik qualification, dossier ve action router

## Baglam

P2.6 lead'i gerekceli siniflandirmali, satis temsilcisine kanitli bir dosya ve
uygulanabilir sonraki aksiyon gostermelidir. Konusma ozeti model tarafindan
uretilebilir; bu metin budget, authority veya timeline kaniti sayilirsa model
uydurmasi score ve route'u degistirebilir. Route kaydi da tekrar gonderiminde
cift aksiyon veya farkli aksiyona donusme riski tasir.

## Karar

1. Rubric aggregate'i ve immutable, published `qualification_rubric_versions`
   kullanilir. Criteria, weight ve thresholds exact version snapshot'inda
   tutulur; varsayilan kriter agirliklari toplam 100'dur.
2. Score yalniz confirmed conversion field, submitted answer ve yapisal
   `lead_context` degerlerinden hesaplanir. Ayni canonical input hash'i ayni
   score, reason code, evidence ve route setini uretir; eksik kriter tahmin
   edilmez ve `QUAL_*_MISSING` olarak gorunur kalir.
3. Dossier `need`, `budget`, `timeline`, `authority`, `objections`, `source` ve
   version/timestamp/source tasiyan consent receipt'lerini ayri saklar. P2.1
   `acceptedAt` receipt'i ve genel lead `granted + timestamp` receipt'i ayni
   kanonik consent modeline donusturulur.
4. `conversations.summary` yalniz `narrative_summary` alanina yazilir. Evidence
   listesi onu okumaz; UI bunu "context only / not scoring evidence" diye
   etiketler.
5. Route allowlist'i deterministiktir: `human`, `booking`, `quote_request`,
   `nurture`, `self_service`. Nurture yalniz tam marketing consent receipt'iyle;
   quote budget+authority, booking timeline, human qualified band veya objection
   ile acilir. P2.6 dis sistem side-effect'i calistirmaz, yalniz niyeti
   kaydeder.
6. Route RPC'si owner/admin/editor/sales rollerine aciktir; viewer ve baska
   tenant reddedilir. Qualification + idempotency key tekildir. Ayni key ayni
   route icin mevcut kaydi dondurur, farkli route icin fail-closed conflict
   verir.
7. Public tablolarda RLS ve explicit minimum grants birlikte uygulanir.
   Qualification yazimi service-only, route secimi authenticated ve DB icinde
   role-checkedir. Security-definer fonksiyonlar bos `search_path` kullanir.

## Alternatifler

- Modelden dogrudan score/route istemek reddedildi: tekrar edilebilirlik ve
  evidence ayrimi kanitlanamaz.
- Summary metninden keyword cikarmak reddedildi: model iddiasini yapisal kanit
  gibi kullanir.
- Route'u yalniz UI state'inde tutmak reddedildi: audit/idempotency ve tenant
  siniri sunucu otoritesinden cikar.
- P2.7 booking/CRM/webhook yan etkilerini burada calistirmak reddedildi: bu task
  yalniz karar ve aksiyon niyeti uretir.

## Sonuclar ve riskler

Her goruntulenen lead exact rubric version, score, reason, evidence, dossier ve
izinli aksiyonlari tasir. Yeni rubric editoru bu task'in kapsami degildir;
varsayilan published v1 idempotent olusur. Lead context yapisal ama server
portundan geldiginden source olarak etiketlenir; gelecekte yeni field alias'lari
rubric version artirilarak eklenmelidir.

## Geri alma

UI ve repository normal kod geri alimiyla kapatilabilir. Uygulanmis migration
degistirilmez; yeni append-only migration ile RPC execute grant'leri geri
cekilir ve yeni qualification/route olusumu durdurulur. Mevcut evidence ve route
audit snapshot'lari sessizce yeniden yazilmaz.
