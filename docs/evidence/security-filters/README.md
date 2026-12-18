# Parite: güvenlik filtreleri (IP, ülke, spam, konu dışı) — BLOCKED (E2E)

Tarih: 2026-12-18. ADR: `docs/decisions/ADR-20261218-guvenlik-filtreleri.md`.
Migration: `supabase/migrations/20261218160000_site_security_filters.sql`.

| Komut                                                                                     | Sonuç                                                      |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `supabase test db .../site_security_filters_test.sql`                                     | 24/24                                                      |
| + `widget_denials`, `widget_runtime`, `plan_feature_flags`, `privacy_data_rights`         | hepsi geçti (153 + privacy dosyası)                        |
| `npm test` (Vitest)                                                                       | 1196/1196 (yeni `security-filters.test.ts` 17, handler +7) |
| `npm run lint`, `npm run typecheck`, `prettier --check`                                   | geçti                                                      |
| `npm run test:e2e -- tests/e2e/widget/security-filters.spec.ts` (derleme dahil, deneme 1) | 0/2: seçici Next rota duyurucusuyla çakıştı (test hatası)  |
| aynı, `--no-build` (deneme 2)                                                             | 0/2: yeni tarayıcı bağlamında loader yüklenmedi            |
| aynı, `--no-build` (deneme 3)                                                             | 375 px worker `0xC0000409` ile çöktü; 1440 px'te engelli   |
|                                                                                           | ziyaretçinin bootstrap isteği 60 sn yanıtsız kaldı         |

E2E'de doğrulanan: panelde hatalı IP reddi (hata durumu), boş durum, kayıt ve
kayıtlı değerin geri okunması (`settings-saved-1440.png`). Doğrulanamayan:
engelli IP'nin gerçek sunucuda 403 alması ve konu dışı mesajın sabit yanıtı.
Bunlar Vitest'te gerçek handler'larla ve sahte store ile geçti; gerçek
`site_security_filters` okuması ve `record_widget_filter_hit` yerel DB'de 20 ms
/ 10 ms içinde döndü, veri biçimi (`inet[]` → metin dizisi) doğru.

Üç denemede düzelmediği için durduruldu. Sonraki adım: makinenin `0xC0000409`
sorunu çözüldüğünde spec tek başına yeniden koşulmalı.

Denenemeyen: Vercel `x-vercel-ip-country` ile gerçek ülke filtresi (yerelde
başlık yok; `WIDGET_CLIENT_COUNTRY_HEADER` boşsa filtre uygulanmaz). Gerçek veya
ücretli API çağrısı yapılmadı.
