# Qualification, dossier ve action router runbook'u

Karar:
[`ADR-20261202-deterministik-qualification-dossier-router.md`](../decisions/ADR-20261202-deterministik-qualification-dossier-router.md).

## Normal isletim

1. `/app/inbox` secili conversation icin published rubric version'ini yukler;
   yoksa siteye `cael-default` v1 idempotent olarak kurulur.
2. `lead_qualifications` satirinda `rubric_version_id`, `input_hash`, score,
   band, reason codes, evidence, dossier, recommended/allowed routes birlikte
   kontrol edilir. Ayni input hash icin birden cok satir olmamalidir.
3. AI ozeti yalniz `narrative_summary` alaninda bulunmalidir. `evidence` icinde
   model ozeti veya kanitsiz budget/timeline/authority varsa yeni route secimini
   durdurun ve incident olarak inceleyin.
4. `lead_route_decisions` secilen aksiyon niyetidir; P2.6 booking, quote veya
   CRM side-effect'i calistirmaz. P2.7 connector bu kaydi tuketecekse kendi
   permission, retry ve idempotency kapilarini ayrica uygulamalidir.

## Yetki ve consent kontrolu

- Viewer dossier'i okuyabilir, route secemez. Owner/admin/editor/sales yalniz
  qualification snapshot'indaki `allowed_routes` icinden secim yapabilir.
- `nurture` icin dossier consent bolumunde purpose `marketing`, text version,
  timestamp/acceptedAt ve source birlikte bulunmalidir. Eksik veya reddedilmis
  consent marketing izni sayilmaz.
- Baska tenant kullanicisi qualification veya route satiri goremez. Anon rolun
  tablo veya RPC erisimi yoktur.

## Olay kontrolu

- Farkli score suphelerinde exact rubric version, canonical input hash, reason
  codes ve evidence source sirasi birlikte karsilastirilir. Summary metni
  karsilastirmaya dahil edilmez.
- Cift route suphelerinde qualification ID + idempotency key unique kaydina
  bakilir. Ayni key farkli route ile kullanilmissa RPC
  `40001 route_idempotency_conflict` vermelidir.
- Route reddinde kullanici rolu, tenant membership, `allowed_routes` ve nurture
  icin consent receipt completeness sirasiyla kontrol edilir.

## Guvenli durdurma ve geri alma

Yeni route kaydini durdurmak icin yeni append-only migration ile
`route_qualified_lead` execute grant'ini geri cekin. Qualification uretimini
durdurmak icin service-role `record_lead_qualification` / ensure RPC
grant'lerini ayni yontemle kapatin. Gecmis snapshot ve route kayitlarini
silmeyin veya yeniden yazmayin.
