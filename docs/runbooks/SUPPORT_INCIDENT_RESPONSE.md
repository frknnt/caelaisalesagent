# P4.4 Support erişimi, incident ve escalation

## Support erişimi

P3.4'ün `support_access_grants` ve `support_read_conversation` akışı zorunludur:
platform staff listesi tek başına yetki vermez; tenant owner/admin gerekçe ve
1-72 saatlik pencere açar. Her okuma `support.conversation_read` audit olayıdır.
Paylaşılan hesap yoktur; en az yetki, MFA, ayrı kişi kimliği ve olay sonunda
revoke gerekir. Export veya ekran görüntüsüne PII kopyalanmaz.

## Severity ve escalation

- P1: cross-tenant/secret/PII açığı, veri kaybı, yaygın yanlış side effect veya
  tam kesinti. Hemen page; incident commander + güvenlik/hukuk.
- P2: birden çok tenant veya kritik akış ağır bozuk. 15 dk içinde on-call.
- P3: sınırlı tenant, workaround var. İş saatinde ürün/engineering.
- P4: soru veya kozmetik sorun. Support kuyruğu.

## Incident akışı

1. Detect: UTC zaman, severity, etkilenen bileşen ve request/trace id.
2. Acknowledge <=15 dk; commander, operations ve communications rolleri.
3. Contain <=30 dk: emergency stop, site `shadow|off`, connector worker veya
   deploy trafik kesme. Yan etki üretmeden önce güvenli handoff.
4. Status: investigating -> identified -> monitoring -> resolved. PII yok.
5. Eradicate/recover: son iyi app release veya roll-forward migration; restore
   gerekiyorsa backup runbook'u ve iki kişi kontrolü.
6. Verify: health, widget, rate limit, RLS deny, worker idempotency, audit ve
   SLO burn. Emergency stop ancak P4.2 gate geçerliyken geri açılır.
7. Postmortem: 2 iş günü; timeline, impact, root cause, contributing factors,
   detection gap, actions/owner/date. Suçlayıcı dil veya müşteri PII yok.

`evaluateIncidentDrill` zaman sırasını, acknowledgement/containment hedefini,
emergency stop, status, support audit ve postmortem owner kanıtını doğrular.
Yerel test yalnız readiness kanıtıdır; kartın gerçek incident exercise kanıtı
ayrı kaydedilir.

## Rollback karar ağacı

- Yalnız app regression: önceki immutable artifact'a trafik çevir.
- Agent kalite/risk: global emergency stop + site `shadow|off`; son yayınlanmış
  agent sürümüne rollback.
- Migration uyumsuzluğu: eski app uyumluysa app rollback; değilse roll-forward
  telafi migration. Migration dosyasını değiştirme.
- Veri kaybı/corruption: yazmayı durdur, restore-to-new-project, doğrula ve
  yalnız onaylı recovery planıyla veri taşı.
