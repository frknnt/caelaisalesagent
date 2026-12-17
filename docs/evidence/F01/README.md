# F01 · Gerçek dil modeli

15–16 Aralık 2026 · ACTIVE

Widget ve iyileştirme eylemi ayrı ayrı yalnız `demo` kaydediyordu. Kurulum ve
ilk taslak da demo modelini ve sıfır bütçeyi kaydediyordu. Artık sunucuda ortak
kayıt var. [Kurulum ve geri alma](../../runbooks/AGENT_YAYIN_VE_ROLLBACK.md)
adımları yayımlanmış sürümün nasıl korunacağını açıklar.

- `npm run lint` ve `npm run typecheck` geçti.
- `npm test` ile 96 dosyada 1116 test geçti. Yeni 19 test
  `tests/unit/anthropic.test.ts` ve `tests/unit/llm-registry.test.ts` içinde. Ağ
  sınırında sentetik Messages yanıtları kullanıldı. Gerçek adaptör, maliyet
  hesabı, araç doğrulaması, yayımlanmış kaynak filtresi ve taslak doğrulaması
  çalıştı. Kaynaksız cevap, zaman aşımı, bütçe, durdurma ve ret senaryolarında
  ziyaretçiye model metni iletilmedi.
- `npm run check` depo genelinde 30 biçim uyarısında durdu. Alt kontroller ayrı
  çalıştırıldı. E2E komutunun standart ve harness derlemeleri geçti.
- İlk ortak Chrome koşusu 13/20 geçti. Rol seçim kutusunun erişilebilir adı,
  Türkçe iyileştirme metinleri ve başlıktaki temsilci bağlantısının sekme sırası
  için test seçicileri düzeltildi. Kaynak yayını ve tekrar gönderme sorunları
  temiz ortamda aynı kontrollerle tekrarlanmadı.
- Ayrı, sıfırdan kurulan yerel ortamlarda demo sağlayıcıyla
  `npm run test:e2e -- --no-build agent-settings.spec.ts improvements.spec.ts --workers=1`
  6/6 ve
  `npm run test:e2e -- --no-build widget-conversation.spec.ts smoke.spec.ts --workers=1`
  15/15 geçti. İki grupta da giriş hazırlığı var. Klavye, kaynaklı yanıt,
  yenileme, bağlantı kaybı, 375 ve 1440 pikselde durumlar, yayın ve geri alma
  doğrulandı.
- Sıfır veritabanında `supabase test db` 1655/1656 geçti.
  `privacy_data_rights_test.sql` test 10, `knowledge_corrections` kişisel veri
  envanterinde bulunmadığı için önceki kayıttaki gibi başarısız.

Ücretli API çağrısı yapılmadı. Canlı kabul için onaylı bir test sitesinde
bilinen bir soruyu, yayımlanan kaynakla eşleşen yanıtı ve aynı isteğin gerçek
kullanım kaydını birlikte doğrulamak gerekiyor. Yerel testler modelin her
iddiasının kaynaktan çıkarılabildiğini kanıtlamaz.
