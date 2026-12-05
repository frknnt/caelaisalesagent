# Shadow mod ve insan inceleme runbook'u

## Amac

Bu runbook, P4.1 site modlarini, shadow inceleme kuyrugunu, dry-run tool
tekliflerini ve pilot kabul/duzenleme/red raporunu guvenli isletmek icindir.

## Modlar

- `off`: Agent musteriye AI yaniti uretmez; acik konusma insan devrine yonelir.
- `shadow`: Agent taslak uretir ancak ziyaretciye gondermez. Taslak yalniz
  yetkili inbox kullanicisina gorunur.
- `automatic`: Agent yaniti normal widget akisi ile gonderilir. Bu moda yalniz
  owner/admin, gerekce ve audit kaydiyla gecebilir.

Editor `off` ve `shadow` secimini yapabilir. Viewer mod degistiremez. Automatic
secen kullanicida owner/admin rolu yoksa islem DB katmaninda da reddedilir.

## Gunluk inceleme akisi

1. `/app/inbox` icinde bekleyen shadow taslagini, kaynaklari ve dry-run tool
   sayisini incele.
2. Taslak dogruysa `Oldugu gibi gonder` sec ve kontrollu bir gerekce gir.
3. Degisiklik gerekiyorsa final metni duzenle, `Duzenleyip gonder` sec ve
   gerekce gir. Sistem eklenen/cikarilan parcayi sunucuda kaydeder.
4. Guvensiz, dayanaksiz veya gereksizse `Reddet` sec ve gerekce gir. Reddedilen
   metin ziyaretciye acilmaz.
5. Ayni karar tekrar gonderilirse ayni payload idempotent sonuc verir; farkli
   karar veya metin conflict olarak reddedilir.

## Tool guvenligi

- Shadow ve automatic widget akislari side-effect tool'u dogrudan calistirmaz.
- Tool cagrisi `dry_run` teklifidir: tool kimligi, dogrulanmis argumanlar ve
  idempotency anahtari review kaydinda tutulur.
- Bir teklif kaydi harici sistemde islemin yapildigi anlamina gelmez.
- Bu task'ta onayli tool executor yoktur. Bir operator dry-run teklifini manuel
  olarak harici sistemde uygulamamalidir; ayri, audit'li executor teslim edilene
  kadar teklif kanit olarak kalir.

## Pilot raporu ve kapanis kapisi

Agent sayfasindaki rapor karar sayisini ve `send`, `edit_send`, `reject`
oranlarini gosterir. P4.1 kapanisi icin:

- Ayni site/tenant sinirlari icinde en az 100 gercek pilot konusmasi karara
  baglanmis olmalidir.
- Oranlar production/pilot kayitlarindan gelmelidir; seed, fixture veya sentetik
  E2E verisi sayilmaz.
- Onaysiz bir dis mesaj veya tool yan etkisi bulunmamalidir.
- Mode degisiklikleri ve review kararlarinin audit kayitlari orneklenerek
  dogrulanmalidir.

## Olay mudahalesi

Onaysiz dis mesaj veya yan etki supheleniliyorsa:

1. Etkilenen siteyi hemen `off` moda al.
2. Konusma, shadow review, audit event ve tool idempotency anahtarlarini koru;
   kayit silme.
3. Harici sistemde yan etki varsa connector run/outbox kanitini eslestir ve
   ilgili runbook'a gore durdur.
4. Tenant kapsamini ve baska sitelere yayilim olup olmadigini kontrol et.
5. Kok neden ve duzeltme test edilmeden `automatic` moda geri donme.

## Geri alma

Hosted migration degistirilmez. Yeni append-only migration ile mutating RPC
grant'leri kapatilir, siteler `off` moda alinir ve UI normal kod geri alimiyla
kaldirilir. Karar/audit ledger'i korunur.
