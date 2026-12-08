# P4.4 Backup, restore ve zero-downtime migration

Supabase'in güncel dokümanına göre hosted günlük backup/PITR database'i kapsar;
Storage nesnelerini ve custom role parolalarını kapsamaz. Production hedefi
üzerine restore erişimi keser. Bu nedenle normal tatbikat **yeni izole proje**
veya local `restore_drill` database'ine yapılır; production üzerine yerinde
restore ancak onaylı gerçek incident'te seçilir.

## Hedefler ve sahiplik

- RPO: PITR etkinse en çok 2 dakika; değilse planın günlük backup aralığı.
- RTO: kritik database için 60 dakika hedef; gerçek boyutla ölçülüp güncellenir.
- Haftalık: backup listesi/yaşı kontrolü. Aylık: restore-to-new-project drill.
- Sahip: on-call operator; ikinci kişi restore hedefini ve zamanı doğrular.
- Storage: ayrı object inventory/export ve örnek dosya checksum kontrolü.

## Logical restore drill

1. Kaynak ve boş hedef açılır. Hedef loopback olmalı ve database adı
   `restore_drill` içermelidir; araç aksi durumda durur.
2. `pg_dump`, `pg_restore`, `psql` aynı Postgres major sürümünden PATH'te olur.
3. Yalnız proses ortamına iki URL verilir; komut bunları yazdırmaz:

```powershell
$env:CAEL_RESTORE_SOURCE_DATABASE_URL = '<source>'
$env:CAEL_RESTORE_TARGET_DATABASE_URL = '<empty-loopback-supabase-base>'
$env:CAEL_RESTORE_TARGET_CONFIRMATION = 'isolated restore drill'
npm run ops:restore-drill
```

4. Hedef, migration/seed uygulanmamış temiz Supabase platform tabanıdır. Araç
   resmi CLI ile application schema, migration schema ve
   `auth,private,public,supabase_migrations` verisini bu sırayla yükler; Storage
   nesneleri ayrıca taşınır. Migration ve kritik satır sayıları yanında table/
   function ACL ile RLS policy imzalarını, Storage bucket ve PGMQ queue
   sayılarını karşılaştırır. Ardından uygulama smoke, tam pgTAP allow/deny, Auth
   ve en az bir Storage object checksum doğrulanır. Bu kontrollerden biri
   geçmezse veri sayıları eşleşse bile restore başarısızdır.
5. Kanıt: incident/change ID, backup timestamp, kaynak/hedef ref (secret yok),
   başlangıç/bitiş, fingerprint, smoke/RLS/Storage sonucu, operator/reviewer.
6. Tatbikat hedefi kanıt alındıktan sonra ayrı, açık destructive onayla silinir.

## Hosted restore

Backup/PITR önce yeni projeye restore edilir. Cron/webhook/wrapper dış etki
üretebiliyorsa logical restore seçilir ve egress açılmadan incelenir. Restore
sonrası custom role parolaları, Auth settings/keys, Realtime, Edge Functions,
Storage objects ve integrations ayrı doğrulanır. Vault encryption root key
taşınmadan encrypted değerler okunabilir kabul edilmez.

## Zero-downtime migration

1. Migration append-only; dashboard SQL/Table Editor ile remote şema değişmez.
2. Expand: nullable kolon veya yeni tablo; index `CONCURRENTLY`; constraint önce
   `NOT VALID`; kısa `lock_timeout`/`statement_timeout`.
3. Deploy: eski ve yeni uygulama şemayla birlikte çalışır; dual-read/write
   gerekiyorsa idempotent uygulanır.
4. Backfill: küçük batch, gözlenen lock/replica lag ve durdurulabilir cursor.
5. Contract: eski alan ancak en az bir release sonra, kullanım sıfır kanıtıyla.
6. `npm run ops:migration-check` tüm migration'ları bariz blocking/destructive
   desene karşı tarar ve CI `quality` job'unda koşar; insan review'un yerine
   geçmez. Ayrıntı aşağıda: "Migration güvenlik kontrolü".
7. Staging'de sıfır DB reset, mevcut DB'ye `migration up`, tüm pgTAP ve app
   smoke çalışır. Production öncesi `db push --dry-run --remote` çıktısı iki
   kişi tarafından incelenir. Gerçek `--remote` push açık deploy onayı ister.

## Migration güvenlik kontrolü

`npm run ops:migration-check` (`scripts/check-migration-safety.mjs`) her
migration'ı statement bazında tarar. Kurallar:

| Kural                                | Ne yakalar                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------- |
| `no-drop-table`, `no-drop-column`    | Geri alınamayan silme; contract adımı ayrı onayla yapılır.                  |
| `no-truncate`                        | Tablo boşaltma.                                                             |
| `no-blocking-index`                  | `CONCURRENTLY` olmadan index; tabloya yazmayı build boyunca kilitler.       |
| `no-immediate-column-default`        | Mevcut tabloya `DEFAULT` ile kolon; volatile default tabloyu yeniden yazar. |
| `no-immediate-constraint-validation` | `NOT VALID` olmadan constraint; tüm satırları kilit altında doğrular.       |

Son üç kural yalnız **mevcut** tabloya uygulanır: aynı migration'da
`create table` ile açılan tabloyu henüz kimse okumaz/yazmaz, kilit riski yoktur.
Silme kuralları her tabloda geçerlidir.

Uygulanmış migration'lar append-only olduğu için eski bulgular yerinde
düzeltilemez. Bunlar `supabase/migration-safety-baseline.json` içinde dosya,
SHA-256 ve kural/tablo sayısıyla kayıtlıdır (26 bulgu, 11 dosya; gerçek risk
olanı `20261206210000_p5_4_knowledge_change_review.sql`: mevcut
`knowledge_sources` tablosuna anında doğrulanan FK ve blocking index). Kontrol
şu durumda başarısız olur:

- baseline dışında herhangi bir bulgu (yeni migration veya listelenen dosyada
  fazladan bulgu),
- baseline'daki bir dosyanın içeriği değişmişse (`reviewed-migration-changed`).

Yeni migration için baseline'a kayıt eklenmez; migration düzeltilir. Bulgu
gerçekten kaçınılmazsa (ör. bilinçli contract adımı) baseline girdisi ayrı
PR'da, `note` alanında gerekçeyle ve iki kişi review'uyla eklenir.
`node scripts/check-migration-safety.mjs --print-baseline` yalnız inceleme için
çıktı verir, dosya yazmaz. Tek dosya: `npm run ops:migration-check -- <file>`.

### Mevcut tabloda index ve FK deseni

Supabase CLI 3.4 migration dosyasını transaction'a sarmaz (2026-12-08'de local
`migration up` ile doğrulandı); `CONCURRENTLY` bu yüzden çalışır. Kısmi uygulama
riskini azaltmak için concurrent index **kendi migration dosyasında tek
statement** olur:

```sql
-- 20270101090000_knowledge_sources_approved_version_idx.sql
create index concurrently if not exists knowledge_sources_approved_version_idx
  on public.knowledge_sources (organization_id, approved_version_id)
  where approved_version_id is not null;
```

Yarıda kalan concurrent build `INVALID` index bırakır; `if not exists` onu
atlayacağı için önce kontrol edilir ve gerekirse yeni bir migration'da
`drop index concurrently if exists ...` ile kaldırılıp yeniden kurulur:

```sql
select indexrelid::regclass from pg_index where not indisvalid;
```

FK ve CHECK iki adımda eklenir; ilk adım yalnız yeni satırları denetler ve kısa
kilit alır, doğrulama `SHARE UPDATE EXCLUSIVE` ile okuma/yazmayı engellemeden
koşar:

```sql
-- 1. migration: kısa kilit, eski satırlar taranmaz
set lock_timeout = '5s';
alter table public.knowledge_sources
  add constraint knowledge_sources_approved_version_fkey
    foreign key (organization_id, approved_version_id)
    references public.knowledge_versions (organization_id, id)
    on delete set null (approved_version_id)
  not valid;

-- 2. migration (gerekirse ayrı release): eski satırları kilitsiz doğrular
alter table public.knowledge_sources
  validate constraint knowledge_sources_approved_version_fkey;
```

Unique constraint için önce `create unique index concurrently ...`, sonra
`alter table ... add constraint ... unique using index ...`. Kolon eklerken
default verilecekse sabit (non-volatile) değer kullanılır; volatile değer
(`now()`, `gen_random_uuid()`) gerekiyorsa kolon nullable eklenir, batch
backfill yapılır, ardından `NOT NULL` için önce `check (...) not valid` +
`validate`, sonra `set not null`.

Rollback schema'yı geriye yazmak değildir: app/config roll back veya roll
forward yapılır; uygulanmış migration değiştirilmez, telafi migration'ı eklenir.

## Resmî kaynaklar (2026-12-05 kontrolü)

- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/clone-project
- https://supabase.com/docs/guides/deployment/database-migrations
- https://supabase.com/docs/guides/deployment/going-into-prod
