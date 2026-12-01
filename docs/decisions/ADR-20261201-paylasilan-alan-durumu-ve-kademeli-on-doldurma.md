# ADR-20261201: Paylaşılan alan durumu ve kademeli ön doldurma

- Durum: Kabul edildi
- Task: P2.3
- Tarih: 2026-12-01
- Genişlettiği kararlar: `ADR-20261126-widget-konusma-ve-session-hafizasi`,
  `ADR-20261126-llm-provider-ve-agent-dongusu`

## Bağlam

P2.2 her yüzeyde aynı formu açıyor ama sohbette söylenen bilgiyi bilmiyordu;
ziyaretçi adını, e-postasını ve bütçesini iki kez yazıyordu. Kullanıcı mesajı
güvenilmez veridir; yanlış çıkarılan bir e-posta veya bütçe onaysız kayda
geçmemelidir.

## Karar

1. **Alan deposu:** `conversion_session_fields` (oturum + alan başına tek
   satır): değer, `source` (`conversation_rule`, `conversation_model`,
   `visitor_form`), `confidence` (0-1), `status` (`suggested`, `provided`,
   `confirmed`, `rejected`). Üyeler kendi organizasyonunu okur; anon hiçbir şey,
   authenticated hiçbir şey yazamaz. Yazma yalnız service-role RPC'leriyle.
   `conversion_sessions.conversation_id` formu açıldığı konuşmaya bağlar (aynı
   site SQL'de zorunlu).
2. **Kritik alan:** `email`, `phone`, `date` tipleri ve id/etiketinde
   budget/bütçe geçen `number` alanı. Kural TS
   (`lib/conversion-state/fields.ts`) ve SQL'de
   (`private.conversion_critical_field_ids`) aynıdır; schema sözleşmesi
   değişmedi.
3. **Onay DB'de zorunlu:** `complete_conversion_session` (aynı imza, append-only
   `create or replace`) cevapta bulunan her kritik alan için `confirmed`
   durumunda ve gönderilen değerle birebir aynı bir satır ister; yoksa
   `23514 conversion_field_unconfirmed`. Kaydetme RPC'si hiçbir zaman
   `confirmed` yazamaz; onay ayrı RPC'dir, yalnız `provided` değeri ve görünen
   değerle eşleşirse onaylar. Değer değişince onay düşer. Bu P2.2'nin tüm
   yüzeyleri için geçerlidir (P2.2 testleri onay adımı eklenerek güncellendi,
   beklenti gevşemedi).
4. **Extraction:** Yalnız ziyaretçi mesajları (asistan metni asla) kaynak olur.
   Kural tabanlı çıkarım her zaman çalışır (maliyetsiz, deterministik). Model
   çıkarımı P1.3 portu üzerinden `propose_field_values` tool çağrısıdır; her
   değer bilinen ve doldurulabilir alana ait olmalı, alanın kendi validation'ını
   geçmeli ve ziyaretçinin yazdığı bir alıntıyı (`evidence`) göstermelidir;
   confidence 0.85 ile sınırlanır. Hata/refusal yan etkisiz kurala düşer. Bugün
   gerçek sağlayıcı olmadığı için çalışan sistemde model çıkarımı bağlı değildir
   (demo sağlayıcı dil modeli değil); fake provider ile test edilir. Gerçek
   sağlayıcı eklenince guarded call ile `extractCandidates`'e verilir.
5. **Birleştirme:** En yeni söz kazanır. Aday yalnız saklı durumdan sonra
   söylenmişse ve değer farklıysa `suggested` olarak yazılır (onaylı değeri bile
   yeniden inceleme ister). Formda daha sonra yapılan düzenleme ve reddedilen
   öneri sohbetle ezilmez. Consent ve dosya alanları hiçbir zaman doldurulmaz.
6. **Gösterim:** confidence ≥ 0.6 değer input'a girer ve "From your chat" olarak
   işaretlenir; altındaki değer yalnız "Use this / Dismiss" önerisi olarak
   sunulur. Son adımdan sonra review ekranı gelir; kritik alanlar tek tek
   onaylanmadan Submit kapalıdır.
7. **Chat ↔ form:** Token frame'den çıkmaz. Form iframe'i (aynı origin) frame'e
   oturum id'sini `postMessage` ile bildirir; frame
   `POST /api/conversions/v1/prefill`'i kendi widget token'ıyla çağırır ve
   durumu forma geri verir. Kart her açılışta ve her bitmiş cevaptan sonra
   tazelenir. Form ilerlemesi (`bilinen/toplam`) karta yazılır. Agent prompt'una
   açık formun bilinen/eksik alan **etiketleri** (operatör metni, değer değil)
   eklenir; `SYSTEM_PROMPT_VERSION` `agent-core-2026-12-01.1`.

## Alternatifler

- Onayı yalnız uygulamada denetlemek: service-role çağrısı atlayabilirdi;
  reddedildi.
- Token'ı form iframe'ine vermek: ADR-20261124 "token yalnız frame belleğinde"
  kuralını genişletirdi; reddedildi.
- Ayrı `complete_v3` fonksiyonu: eski fonksiyon açık kalıp onaysız yol
  bırakırdı; reddedildi.

## Sonuçlar ve riskler

- Form oturum id'si hâlâ taşıyıcı anahtardır; alan API'si için dağıtık rate
  limit production öncesi gerekir (P2.2 riskiyle aynı).
- Kural çıkarımı İngilizce/Türkçe temel kalıplarla sınırlıdır; göreli tarih
  ("yarın") çıkarılmaz.
- `validateSubmission` takvim dışı tarihi (31.02) kabul ediyor (P2.1); çıkarım
  bunu ayrıca eler, form yolu için ayrı düzeltme gerekir.
- Geri alma: yeni append-only migration ile RPC grant'leri kapatılır ve
  `complete_conversion_session` P2.2 gövdesine döndürülür.
