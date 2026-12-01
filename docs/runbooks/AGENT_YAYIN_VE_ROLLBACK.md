# Agent yayın, preview ve rollback runbook'u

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
