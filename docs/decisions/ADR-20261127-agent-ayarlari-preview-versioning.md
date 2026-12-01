# ADR: Agent ayarları, izole preview ve yayın sürümleri

- Tarih: 2026-11-27
- Durum: Kabul edildi
- Task: P1.6

## Bağlam

Taslak ayarların canlı widget'ı değiştirmemesi, kaynak kapsamının sürümle
birlikte sabitlenmesi, yayın ve rollback'in yarış koşullarında atomik kalması ve
preview'ın gerçek konuşma, lead, event, metrik veya tool yan etkisi üretmemesi
gerekiyordu. Model, maliyet, hız limiti ve acil durdurma ayrıca yalnız sunucu
otoritesinde uygulanmalıdır.

## Karar

- `agents` site başına yayın/taslak işaretçisini ve sürümden bağımsız acil
  durdurmayı taşır. `agent_versions` immutable ayar snapshot'ıdır;
  `agent_version_sources` yalnız o sürümün onaylı ve fresh kaynak kapsamını
  sabitler. `agent_publication_events` publish, rollback ve emergency-stop
  geçmişini append-only tutar.
- Save her seferinde yeni draft sürümü oluşturur; published işaretçiye dokunmaz.
  Publish ve rollback `SECURITY DEFINER`, boş `search_path`, actor+tenant rol
  kontrolü, satır kilidi ve conflict koduyla tek transaction'da çalışır.
- Owner/Admin/Editor yönetir. Viewer tenant içindeki ayarları okuyup izole
  preview çalıştırabilir, ancak hiçbir mutasyon RPC'si başarılı olmaz. Anon ve
  başka tenant veri göremez; doğrudan browser yazma grant'i yoktur.
- Preview, kayıtlı draft snapshot'ını okuyan saf ve deterministik bir
  simülasyondur. LLM adapter, conversation/message, lead, audit/event, metric ve
  tool portlarına bağlanmaz. UI bunu açıkça “simulated / isolated” olarak
  gösterir.
- Runtime yalnız published snapshot'ı yükler. Provider/model ve maliyet
  limitleri mevcut LLM portuna server-side override olur; kaynak araması
  snapshot source ID'leriyle daraltılır. Emergency stop env veya DB
  katmanlarından biri açıksa fail-closed'dur. Site hız limiti Postgres
  rate-limit RPC'sinden geçer.
- Widget başlığı ve welcome metni yalnız published sürümden okunur; draft widget
  çıktısını değiştirmez. AI disclosure daima ayrı ve değiştirilemez kalır.

## Sonuçlar ve riskler

Gerçek provider adapter'ı hâlâ yoktur; kayıtlı olmayan provider/model güvenli
handoff üretir. Kaynak sonradan disabled/stale olursa snapshot'ta kalsa da
retrieval'ın mevcut freshness/lifecycle filtresi sonuç döndürmez. Rate limit
Postgres'e bağlıdır; DB erişilemezse agent çağrısı güvenli biçimde durur.

## Geri alma

Hosted ortama uygulanmadı. UI/runtime dosyaları geri alınabilir. Uygulanmış
migration değiştirilmez; yeni append-only migration ile mutasyon ve rate-limit
RPC grant'leri kapatılır. En hızlı operasyonel durdurma `LLM_EMERGENCY_STOP=on`
veya paneldeki site emergency stop'tur.
