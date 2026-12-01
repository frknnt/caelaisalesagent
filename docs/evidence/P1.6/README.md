# P1.6 kanıtları

- Tarih: 2026-11-28
- Task: Agent ayarları, preview ve versioning
- Ortam: Yerel production build, gerçek Chrome, ayrı sıfır Supabase stack'leri
- Harici/ücretli çağrı: Yok; `demo` adapter ve deterministik sandbox preview

## Zorunlu test eşlemesi

| Kriter                              | Kanıt                                                                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draft published agent'ı etkilemiyor | pgTAP `new draft cannot affect the published agent`; E2E DB published pointer ve agent adı v1'de kalır                                                    |
| Rollback                            | pgTAP publish v1 → v2 → rollback v1 ve append-only event; E2E tek düğmeyle v1 pointer'ı geri gelir                                                        |
| Editor / Viewer                     | pgTAP Editor save/publish/rollback/emergency-stop allow, Viewer mutation deny; Chrome Editor save, Viewer read-only + preview                             |
| Preview data isolation              | Saf preview unit testleri; E2E öncesi/sonrası `conversations`, `messages`, `audit_events`, `llm_call_metrics` sayaçları aynı; başka tenant RLS deny       |
| Kaynak kapsamı                      | Save yalnız aynı tenant/site approved+ready+fresh kaynak kabul eder; immutable source snapshot; unit runtime yalnız published source ID sonucunu döndürür |
| Model / maliyet / hız / stop        | Published runtime override, Postgres site rate limiter, env+DB emergency stop; pgTAP server-only rate RPC ve stop otoritesi                               |

## Kalite kapıları

| Komut                                                          | Sonuç                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `CAEL_NEXT_DIST_DIR=.next-check npm run check`                 | PASS: format, lint, typecheck, 33 dosya / 554 unit+component, production build |
| Ayrı sıfır DB'de `supabase test db`                            | PASS: 18 dosya / 485 pgTAP                                                     |
| P1.6 pgTAP                                                     | PASS: 27/27 allow/deny, draft/publish/rollback, tenant, rate limit             |
| `supabase db advisors` security + performance `--fail-on warn` | PASS: ikisi de `No issues found`                                               |
| `DATABASE_TYPES_WORKDIR=<isolated> npm run db:types:check`     | PASS: public schema tipleri eşleşiyor                                          |
| P1.6 + mevcut smoke Chrome E2E                                 | PASS: 6/6, iki production build                                                |

## UI ve erişilebilirlik

- `screenshots/agent-settings-{375,768,1024,1440}.png`
- Dört viewport'ta yatay taşma yok; her turda axe WCAG 2A/2AA/2.1AA/2.2AA ve
  best-practice sonucu sıfır violation.
- Klavyede Agent name → Tone odağı; görünür label/focus; pending/success/error
  feedback; empty, loading ve route error component testleri.
- Görsel incelemede form, isolated preview, release controls ve version history
  mobilde tek kolon, masaüstünde iki kolon okunaklıdır.

## Denenemeyenler

- Hosted Supabase ve production deploy.
- Gerçek/ücretli LLM provider adapter'ı ve provider kalite testi.
- Safari, Firefox, gerçek telefon ve gerçek ekran okuyucu; Chrome + axe + klavye
  kanıtı vardır.
- Repository'de `docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md` yoktu; mevcut app
  tasarım dili ve UI/UX erişilebilirlik rehberi kullanıldı.

## Risk ve geri alma

Gerçek provider kayıtlı değilse runtime güvenli handoff üretir. Kaynak sonradan
disabled/stale olursa snapshot'ta kalsa da retrieval sonuç döndürmez. Hosted
migration uygulanmadı. UI/runtime geri alınabilir; uygulanmış DB için eski
migration değiştirilmeden yeni append-only migration ile RPC grant'leri
kapatılır. Acil durdurma panelden veya `LLM_EMERGENCY_STOP=on` ile yapılır.
