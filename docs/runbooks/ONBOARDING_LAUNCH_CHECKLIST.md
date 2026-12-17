# Onboarding launch checklist runbook'u (P3.5)

> **2026-12-15 güncellemesi:** Sekiz adımlı kontrol listesi sayfası kaldırıldı;
> `/app/onboarding` artık `/app/setup` sihirbazına yönlenir. Kurulum tek yoldur:
> Bilgi → Kişilik (isteğe bağlı "Hazır paketle başla") → Görünüm → Yayın
> (Dene → Yayınla → Sitenize ekleyin). "Kuruldu" durumu, widget sitede ilk kez
> yüklendiğinde otomatik yazılır. Karar:
> [`ADR-20261215-plan-talebi-tek-kurulum-yolu.md`](../decisions/ADR-20261215-plan-talebi-tek-kurulum-yolu.md).
> Aşağıdaki içerik geçmiş kayıt olarak duruyor; veritabanı fonksiyonları
> (`start_onboarding`, `publish_onboarding`) silinmedi.

Karar:
[`ADR-20261205-onboarding-wizard-ve-template-pack.md`](../decisions/ADR-20261205-onboarding-wizard-ve-template-pack.md).

## Yeni müşteri

1. Owner/admin `/app/onboarding` sayfasında template pack seçer, site adı ve
   hostname girer. 30 günlük preview domain ve preview anahtar açılır.
2. Knowledge: pack demo metni düzenlenip eklenir. Ingestion worker işledikten
   sonra kaynak `ready` olur ve **Approve** ile onaylanır.
3. Agent: ad ve AI açıklamalı karşılama mesajı kaydedilir (taslak). Gelişmiş
   ayarlar `/app/agent`'ta.
4. Form ve sonuç: pack formu ve instant result şablonu yayınlanır.
5. Route: `https` insan devri sayfası girilir; varsayılan rubric kurulur.
6. Test: preview çalıştırılır; kanıt (soru, yanıt, geçti/kaldı, sürüm) saklanır.
   Yeni draft yeni test ister.
7. Publish: `publish_onboarding` bütün adımları yeniden kontrol eder.
8. Production domain doğrulaması için `WIDGET_KURULUM_VE_ANAHTAR.md`.

## Sorun giderme

- "Complete the earlier steps first": önceki adım açık; checklist'te ilk "To do"
  adımına dönün.
- Publish `onboarding_step_missing`: mesajdaki adımı tamamlayın; kayıt değişmez.
- Kanıt yanlışsa silinmez; agent'ı düzeltip yeni preview çalıştırın.

## Performans ve erişilebilirlik bütçesi

- Sayfa server-render; istemci JS'i yalnız `SubmitButton` (form durum
  göstergesi). Ek bundle yok, pack verisi statik modül.
- Widget bütçesi P0.5/P1.4 performans testlerinde
  (`tests/e2e/widget/ performance.spec.ts`) kalır.
- Her adım `region` + başlık, ilerleme `aria-current="step"`, durum metni
  renkten bağımsız; dokunma hedefleri en az 44 px; 375 px'te yatay taşma yok.
- Lighthouse, fiziksel ekran okuyucu ve yavaş ağ ölçümü bekliyor (P3.5 ilerleme
  kaydı).
