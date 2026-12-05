# Ajans müşteri onboarding ve white-label runbook'u

Karar:
[`ADR-20261204-agency-client-tenant-hierarchy.md`](../decisions/ADR-20261204-agency-client-tenant-hierarchy.md).

## Yetki matrisi

| Rol                | Portfolio      | Client yönetimi | Template clone | Brand kit   | Connector/secret          | Onay      |
| ------------------ | -------------- | --------------- | -------------- | ----------- | ------------------------- | --------- |
| Agency owner/admin | Oku            | Yönet           | Yap            | Yönet       | Yönet; plaintext okuyamaz | İstek aç  |
| Agency operator    | Oku            | Hayır           | Yap            | Yönet       | Hayır                     | İstek aç  |
| Agency viewer      | Oku            | Hayır           | Hayır          | Hayır       | Hayır                     | Hayır     |
| Client approver    | Kendi client'ı | Salt okunur     | Hayır          | Salt okunur | Hayır                     | Karar ver |
| Client read-only   | Kendi client'ı | Salt okunur     | Hayır          | Salt okunur | Hayır                     | Hayır     |

## Dört saat altı kurulum akışı

1. Client organization edge'inin doğru ajansa bağlı olduğunu doğrula.
2. Portfolio'da client'ı seç, onaylı template sürümünü ve site adını gir,
   `Clone workspace` çalıştır.
3. Client ve gerekirse site brand kit'ini kaydet; asset'i private
   `brand-assets/<organization>/<site|_client>/` yoluna yükle.
4. Custom domain'i mevcut domain doğrulama akışıyla siteye bağla. Doğrulanmadan
   primary/public kabul etme.
5. Connector gerekiyorsa owner/admin ile yapılandır. Secret'ı loga, browser
   payload'ına veya ekran görüntüsüne koyma.
6. `template_clone`, `brand_kit` veya `custom_domain` için müşteri onayı aç;
   approver kararı olmadan müşteri yayını sayma.
7. Client read-only hesabıyla portfolio/site/domain/connector çapraz erişim deny
   kontrolünü tamamla.

## Güvenli durdurma

Client edge'ini `paused` yap, ilgili connector config'leri disable et ve custom
domain'i primary olmaktan çıkar. Geçmiş clone snapshot'ını, approval kararını ve
connector run ledger'ını silme.
