# ADR: Yanıt kredisi ve model çarpanı (Denetim F08)

Durum: **Kabul edildi** (denetim raporu ve kullanıcının paketleme önerisi,
2026-12-16).

## Bağlam

Paketler kredi üzerinden satılacak, ancak arka uçta kredinin karşılığı yoktu.
`plan_entitlements` yalnız mesaj, kaynak işleme ve maliyet gibi metrikleri
tutuyordu. `consume_entitlement` yanıtı hangi modelin ürettiğini bilmiyordu. Bu
yüzden model maliyetindeki fark plana yansımıyordu.

## Kredi tanımı

| Konu                    | Karar                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------- |
| 1 kredi                 | Varsayılan modelle (`claude-haiku-5-5`) üretilen bir asistan yanıtı                    |
| Gelişmiş model          | `claude-sonnet-5-5` yanıtı 10 kredi                                                    |
| Arka plan çağrıları     | Çıkarım ve puanlama ayrıca düşülmez. Bunlar yanıt kredisine dahildir                   |
| Bilgi işleme            | Kredi harcamaz. Eğitim boyutu limitiyle sınırlanır (`storage`, `ingestion`)            |
| Kredi bitince           | Model çağrılmaz. Güvenli metin gösterilir ve konuşma insana devredilir. Yan etki olmaz |
| Paketler (F06 atayacak) | Deneme 300 toplam, Başlangıç 1.500/ay, Büyüme 8.000/ay, Ölçek 30.000/ay                |
| Ek paket                | +1.000 kredi, yalnız o fatura dönemi için                                              |

## Karar

- `credits` yeni bir **akış metriğidir**: her fatura döneminde sıfırdan sayılır
  ve `usage_ledger`'a `source = 'reply'` olarak yazılır. Zorlama mevcut
  `private.consume_entitlement` yolundan geçer. Bu yol tenant abonelik satırını
  `FOR UPDATE` ile kilitlediği için eşzamanlı yanıtlar limiti aşamaz.
- Çarpan `public.model_credit_rates` tablosundadır. Her satırda model kimliği,
  yanıt başına kredi ve geçerlilik aralığı (`valid_from`, `valid_to`) vardır.
  Her model için tek bir açık oran bulunur. Eski oranlar silinmez, geçmiş
  korunur. Katalog oturum açmış kullanıcılara okunur. Yazma yalnız
  `service_role` ve `platform_set_model_credit_rate` ile olur. Bu fonksiyon
  `platform_admin` veya `platform_billing` rolü, MFA ve gerekçe kodu ister ve
  Cael işlem kaydına yazılır.
- Başlangıç oranları: `claude-haiku-5-5` = 1, `claude-sonnet-5-5` = 10. Demo
  modelleri de 1 kredidir: `demo-1` (env varsayılanı), `demo-extractive-1` (test
  harness'ı) ve `grounded-demo-v1` (yayınlanan ajanın varsayılanı). Bunlar yerel
  demo adaptörüdür. Dil modeli değildir ve ücret doğurmaz. Kredi yolunun ücretli
  çağrı olmadan test edilmesi için varsayılan model gibi sayılır.
- **İki aşama:**
  1. Model çağrısından önce `reply_credit_check(organization, model)` çalışır.
     Kredi yetmezse, model bilinmiyorsa veya plan beklemedeyse model çağrılmaz.
     Döngü `credits_exhausted` ya da `credits_unavailable` nedeniyle devreder.
  2. Yanıt kabul edildikten sonra, herhangi bir yan etkiden önce
     `consume_reply_credits(reply, model)` çalışır. Tenant, çağıranın verdiği
     değerden değil yanıt satırından alınır. Anahtar `credits:reply:<id>` olduğu
     için aynı yanıt bir kez düşülür. Yarışta son krediyi başka bir yanıt
     aldıysa bu yanıt atılır ve konuşma devredilir.
- **Fail-closed:** Oranı olmayan model ücretsiz geçmez, yanıt üretilmez. Kredi
  defteri okunamazsa da yanıt üretilmez. Kredi satırı olmayan planda
  `entitlement_missing` hatası verilir ve konuşma devredilir.
- Bekleyen (`pending`) abonelik, canlı mesaj gibi kredi de harcayamaz.
- Model başarısız olursa (ret, zaman aşımı, araç hatası) kredi düşülmez.
  Gerçekleşen model maliyeti `llm_cost_micros` olarak ölçülmeye devam eder.
- Kredi yalnız widget yanıtlarına uygulanır. Bunlara gölge mod taslakları da
  dahildir. Panel önizlemesi ve iyileştirme taslakları müşteriye satılan yanıt
  değildir. Bunlar günlük bütçe ve maliyet limitiyle sınırlanır.
- Mevcut planlara sınırsız (`null`) kredi satırı eklenir. Böylece mevcut
  müşterilerin davranışı değişmez. Sonradan oluşturulan plan, `message`
  satırıyla birlikte tetikleyici üzerinden sınırsız kredi satırı alır. Paket
  kredilerini atamak F06'nın işidir.
- `credits` ek paket tanımı (`+1.000`) fiyatsız ve kapalı olarak eklenir.
  Fiyatını Cael belirler ve paketi Cael açar.
- Müşteri abonelik ekranındaki kullanım listesinde "Kredi (bu dönem)" satırı ve
  kalan kredi gösterilir.

## Alternatifler

- **Ön rezervasyon (çağrıdan önce düş, hatada iade et):** Akış metrikleri
  negatif kayıt kabul etmez ve iade için ayrı bir defter gerekirdi. Rezervasyon
  yerine "önce kontrol, kabulde düş, yarışta yanıtı at" seçildi.
- **Çarpanı env veya kodda tutmak:** Personelin denetimli değiştirebilmesi için
  veritabanı seçildi. Geçmiş yanıtların hangi oranla düşüldüğü de bu sayede
  korunur.
- **`message` metriğini krediye çevirmek:** Ziyaretçi mesajı ölçümü ve kota
  devri (P3.3) olduğu gibi kalsın diye ayrı metrik seçildi.

## Sınırlar ve riskler

- Yarışta, kontrolü geçip son krediyi kaçıran yanıtın akış parçaları ziyaretçiye
  ulaşmış olabilir. Yanıt kaydedilmez ve konuşma devredilir. Model maliyeti
  ölçülür. Kredi limiti aşılmaz.
- Deneme paketindeki "300 toplam" kredi aylık akışla tanımlanır. Deneme süresi
  tek dönem olmalıdır. Dönemler arası toplam limit F06 ile ele alınır.
- Yönetim panelindeki plan limiti formu (`platform_set_plan_limits`) ve müşteri
  özeti henüz `credits` metriğini listelemiyor. Bu F06'nın kapsamıdır.
- Kredi satırı olmayan bir plan oluşturulursa yanıtlar devredilir ve abonelik
  sayfası `BILLING_USAGE_INCOMPLETE` hatası verir.

## Geri alma

Yeni bir append-only migration ile `consume_entitlement`, `check_entitlement`,
`set_entitlement_override` ve `billing_usage_overview` önceki tanımlarına döner.
Kredi RPC'leri, tetikleyici ve oran tablosu kaldırılır. Kodda `agent-runtime.ts`
içindeki `credits` bağlantısı çıkarılır. Defterdeki kredi kayıtları silinmez.
