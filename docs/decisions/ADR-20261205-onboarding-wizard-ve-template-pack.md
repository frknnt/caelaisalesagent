# ADR-20261205: Onboarding sihirbazı ve template pack

## Bağlam

P3.5 yeni müşterinin bir checklist ile yayına alınmasını, kritik adımın
atlanamamasını ve preview kanıtının saklanmasını istiyor. Site, knowledge,
agent, form, sonuç ve router parçaları P0.5-P2.6'da zaten var; sihirbaz bunları
yeniden yazmadan sırayla bağlamalı.

## Karar

- **Run tablosu.** `onboarding_runs` bir siteyi tek bir template pack'e bağlar
  (`agency_consulting`, `b2b_manufacturer`, `education`, `b2b_saas`).
  `start_onboarding` (owner/admin) site ve run'ı tek işlemde açar. Aynı pack her
  seferinde yeni site ve yeni run üretir; clone'lar satır paylaşmaz.
- **Adım durumu veritabanında.** `private.onboarding_steps` sekiz adımı yetkili
  satırlardan hesaplar: aktif domain + anahtar, onaylı kaynak, onaylı kaynağa
  bağlı agent sürümü, yayınlanmış form, yayınlanmış sonuç, rubric + `https`
  handoff URL'si, güncel agent sürümü için geçen preview kanıtı, yayın. UI ve
  server action aynı RPC'yi (`onboarding_status`) okur.
- **Atlanamaz yayın.** `publish_onboarding` her adımı yeniden kontrol eder,
  eksikte `55000 onboarding_step_missing` (detail = adım) döner, sonra mevcut
  `publish_agent_version`'ı çağırır. Server action'lar da önceki adım açıksa işi
  reddeder; UI kilitli adımın formunu göstermez.
- **Preview kanıtı.** Test adımı mevcut sandbox'ı (`simulateAgentPreview`)
  çalıştırır. Kanıt yalnız server'da service role ile
  `record_onboarding_preview` üzerinden yazılır; tarayıcı geçen kanıt üretemez.
  Geçme kuralı deterministiktir: yanıt AI olduğunu açıklamalıdır. Kanıt tablosu
  append-only'dir (trigger; yalnız FK cascade siler).
- **Route adımı.** `configure_onboarding_route` siteye `https` handoff URL'si
  yazar ve P2.6 varsayılan rubric'ini (`ensure_default_qualification_rubric`)
  kurar. İnsana devir yolu yayından önce zorunludur.
- **Template pack kodda.** Pack içeriği (`lib/onboarding/template-packs.ts`)
  mevcut doğrulayıcılardan geçen sentetik demo veridir; iletişim bilgisi ve
  fiyat içermez. Sonuç dikey taksonomisi P2.5'teki üç değerde kalır; yazılım
  pack'i danışmanlık ailesini yazılıma özgü metinle kullanır.
- **Domain.** Sihirbaz 30 günlük preview domain + preview anahtar açar.
  Production domain doğrulaması mevcut kurulum runbook'unda kalır.

## Sonuçlar

- Yayın sırası tek RPC'de zorlanır; yeni bir adım eklemek migration ister.
- Yayından sonra agent değişiklikleri `/app/agent` (rollback'li) üzerinden
  sürer; yeni draft yeni preview kanıtı gerektirir.
- Geri alma: yeni append-only migration ile RPC grant'leri kapatılır; run ve
  kanıt kayıtları silinmez.
