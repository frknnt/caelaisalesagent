# Agent yayın, preview ve rollback runbook'u

## Anthropic kurulumu (F01)

Sağlayıcıyı sunucu yöneticisi seçer. Tarayıcıya anahtar göndermeyin. Gerçek
istekler ziyaretçi mesajını, konuşma bağlamını ve araç sonuçlarını Anthropic'e
iletir. Etkinleştirmeden önce veri aktarımı ve harcama onayını alın.

1. Sunucuda `LLM_EMERGENCY_STOP=on` ile başlayın. `ANTHROPIC_API_KEY` değerini
   secret deposuna, `LLM_PROVIDER=anthropic` ve `LLM_MODEL` değerini sunucuya
   tanımlayın. Model boşsa Haiku seçilir.
2. [Anthropic fiyatlarını](https://platform.claude.com/docs/en/about-claude/pricing)
   doğrulayın. `LLM_PRICING_VERSION` alanına tarife sürümünü girin. Aşağıdaki
   değerler milyon token başına mikro USD ile standart küresel tarife içindir.

| LLM_MODEL         | LLM_PRICE_INPUT_MICROS_PER_MILLION | LLM_PRICE_OUTPUT_MICROS_PER_MILLION | LLM_PRICE_CACHED_INPUT_MICROS_PER_MILLION |
| ----------------- | ---------------------------------: | ----------------------------------: | ----------------------------------------: |
| claude-haiku-5-5  |                             100000 |                              500000 |                                     10000 |
| claude-sonnet-5-5 |                            2000000 |                            10000000 |                                    100000 |

3. `LLM_PER_CALL_MAX_COST_MICROS` ve `LLM_DAILY_BUDGET_MICROS` limitlerini
   belirleyin. Sıfır bütçe ücretli çağrıyı engeller. Haiku için tahmini girdi
   100 bin tokenı aşarsa yüksek tarifeye geçmeden istek durur.
4. Sunucuyu yeniden başlatın. Onaylı, güncel ve indekslenmiş kaynaklarla yeni
   taslak kaydedip inceleyin. Widget için insan onayıyla yayımlayın. Eski demo
   yayınları kendiliğinden geçmez. Ücretli yayında sunucu ve sürüm limitlerinin
   küçüğü uygulanır. Sunucuyla model uyuşmazsa widget temsilciye yönlendirir.
5. Ücretli deneme onayından sonra durdurmayı kapatıp test sitesinde kaynağı
   bilinen bir soru sorun. Yanıt ve kaynak ile `llm_call_metrics` içindeki
   sağlayıcı, model, `is_simulated=false`, token ve maliyeti karşılaştırın.
   Onaylı kanıt yoksa temsilciye devir beklenir. Panel önizlemesi simülasyondur.
   İyileştirme taslakları doğrudan sunucu ayarını kullanır.

Geri almak için acil durdurmayı açın, önceki demo sürümüne dönün ve sunucuda
demo ayarlarıyla sıfır tarifeyi geri yükleyin. Ardından durdurmayı kaldırın.

## Normal yayın

1. `/app/agent` içinde siteyi seçin.
2. Agent adı, ton, welcome, yasak konular, handoff politikası, onaylı kaynaklar,
   model, maliyet ve dakika limitlerini kaydedin. Save yalnız yeni draft üretir.
3. Draft numarasını sandbox preview'da kapsam dışı ve normal bir soruyla test
   edin. Preview “Isolated” ve “simulated” ibarelerini göstermelidir.
4. `Publish draft vN` ile yayınlayın. Yeni widget turn'leri bu snapshot'ı
   kullanır; açık konuşmaların geçmiş mesajları yeniden yazılmaz.

## Sorunda rollback

- Version history'de istenen archived sürümün `Rollback to vN` düğmesini
  kullanın. İşlem atomiktir ve publication event üretir.
- Conflict görünürse sayfayı yenileyin; eski version ID ile kör tekrar yapmayın.
- Sağlayıcı, maliyet veya güvenlik sorunu sürüyorsa `Emergency stop` kullanın.
  Bu ayar draft/publish beklemeden yeni provider çağrılarını durdurur.

## Yetki ve izolasyon kontrolü

- Owner/Admin/Editor: save, preview, publish, rollback, emergency stop.
- Viewer: salt-okunur ayar ve draft preview; mutasyon yok.
- Preview sonrası `conversations`, `messages`, `audit_events` ve
  `llm_call_metrics` sayıları değişmemelidir. Preview sonucu gerçek müşteri
  cevabı veya provider kalite kanıtı değildir.
- Kaynak seçiminde yalnız aynı organization/site içindeki approved, ready ve
  fresh kayıtlar kabul edilir. Sonradan disabled/stale kaynak runtime'da sonuç
  vermez.

## Operasyonel inceleme

```sql
select agent.site_id, agent.emergency_stop, version.version_number,
       version.agent_name, version.provider, version.model,
       version.daily_cost_limit_micros, version.rate_limit_per_minute
from public.agents as agent
left join public.agent_versions as version on version.id = agent.published_version_id;
```

Publication geçmişi `agent_publication_events` tablosundan tenant/site filtresi
ile incelenir. Secret, ziyaretçi mesajı veya preview prompt'u bu tablolara
yazılmaz.
