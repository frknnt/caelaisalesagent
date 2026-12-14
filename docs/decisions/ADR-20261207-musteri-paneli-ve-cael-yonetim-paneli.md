# ADR: Müşteri paneli ile Cael yönetim panelinin ayrılması

Durum: **Kabul edildi.** Müşteri paneli kısmı (1. bölüm) uygulandı. Yönetim
paneli (2. bölüm) P7.1 olarak 2026-12-14'te kodlandı (`/admin`, migration
`20261214100000_p7_1_platform_admin.sql`, runbook
`docs/runbooks/CAEL_YONETIM_PANELI.md`). Açık kalan: pilot veri girişinin
müşteri panelinden taşınması.

## Bağlam

P0–P6 boyunca her task kendi sayfasını `/app` altında açtı ve müşteri paneli 15
düz menü öğesine çıktı. Aynı listede iki farklı kitlenin işleri karıştı:

- **Müşteri işleri:** konuşmalar, temsilci ayarları, bilgi kaynakları, analiz.
- **Cael'in kendi operasyonu:** pilot programı, plan/limit değişikliği
  (`set_entitlement_override`, manuel plan değişikliği), marketplace şablon
  onayı, release gate raporları, destek erişimi.

Bugün platform düzeyinde bir rol yok. Mevcut roller
(`owner/admin/editor/sales/viewer` ve ajans rolleri) hep tek bir müşteri
tenant'ının içindeki rollerdir. Cael operasyonu ya müşteri panelindeki
sayfalardan ya da service-role SQL/script ile yürüyor; bu iş için arayüz ve kişi
bazlı audit izi yok.

## Karar

### 1. Müşteri paneli (`/app`) — uygulandı

- Sol rail 4 bölüme iner: **Genel bakış**, **Temsilci**, **Konuşmalar**,
  **Hesap**. Her bölümün sayfaları üst barda sekme olarak durur.
  - Genel bakış: Özet, Analiz, Gelir, Portföy (Portföy yalnız ajans üyesine).
  - Temsilci: Ayarlar, Bilgi, Akışlar, Formlar, İyileştirmeler, Deneyler.
  - Konuşmalar: Gelen kutusu.
  - Hesap: Plan ve kullanım, Kurulum, Gizlilik (yalnız owner/admin).
- Pilot programı müşteri menüsünden çıkarıldı. Rota ve yetki kontrolleri
  değişmedi; yönetim paneline taşınana kadar URL ile erişilebilir.
- Gizleme yalnız gezinmedir; yetki her sayfanın kendi `requireAuthorization`
  kontrolünde ve RLS'te kalır.

### 2. Cael yönetim paneli — uygulandı (pilot veri girişi hariç)

- Ayrı rota ağacı (`/admin`), ayrı layout; müşteri kabuğunu ve müşteri rollerini
  kullanmaz.
- Yeni platform rolü:
  `private.platform_staff(user_id, role, created_at, revoked_at)`. Roller:
  `platform_admin`, `platform_support`, `platform_billing`. Tablo `private`
  şemasında; kullanıcılar kendileri ekleyemez, satır yalnız
  migration/service-role ile eklenir.
- **Tenant izolasyonunun tek bilinçli istisnasıdır.** Bu yüzden:
  - Varsayılan görünüm yalnız toplu metadatadır: müşteri listesi, plan,
    kullanım, sağlık durumu, son aktivite. Konuşma içeriği, lead ve ziyaretçi
    PII'si varsayılan olarak görünmez.
  - Tenant içeriğine erişim yalnız mevcut `support_access_grants` üzerinden
    olur: gerekçe zorunlu, en fazla 72 saat, müşteri tarafında görünür.
  - Her yönetim işlemi `audit_events` içine işlemi yapan personel, tenant,
    gerekçe ve önce/sonra değeri ile yazılır.
  - Yazma işlemleri yalnız güvenlik-definer RPC'lerdendir; tablo grant'ları
    `platform_*` rollerine doğrudan açılmaz.
  - Personel oturumunda MFA (AAL2) zorunludur.
- İlk sürümde taşınacaklar: müşteri listesi ve detayı, plan/limit override'ı,
  pilot programı, marketplace şablon onayı, release gate raporları, destek
  erişimi talep/iptal.

## Alternatifler

- **Tek panel, rol bazlı gizleme:** Müşteri paneline personel rolü eklemek.
  Reddedildi: personel yetkisi müşteri kabuğundaki her sayfanın kontrolüne
  sızar, bir hata tenant sınırını sessizce açar.
- **Ayrı uygulama/proje:** En güçlü izolasyon ama ayrı deploy, auth ve tip
  paylaşımı maliyeti. İlk sürüm için aynı Next uygulamasında ayrı rota ağacı,
  ayrı layout ve ayrı rol yeterli; gerekirse sonra ayrılabilir.
- **Supabase Studio/SQL ile devam:** Kişi bazlı audit, gerekçe ve MFA yok;
  service-role anahtarının paylaşılmasını gerektirir. Reddedildi.

## Sonuçlar

- Müşteri paneli referans ürünlerdeki gibi sade kalır.
- Cael operasyonu arayüze, audit'e ve en az yetki ilkesine kavuşur.
- Yeni rol, RLS ve RPC'ler pgTAP allow/deny testleri gerektirir.

## Riskler

- Yanlış yazılmış bir platform politikası tüm tenant'ları açabilir. Bu nedenle
  allow ve deny testleri birlikte, her tablo için ayrı yazılır; "platform rolü
  olmayan kullanıcı başka tenant'ı göremez" testi zorunludur.
- Pilot sayfası taşınana kadar müşteri tarafında URL ile açık kalır.

## Geri alma

- 1. bölüm: `app/app/_components/nav-items.ts` önceki düz listeye döner; sayfa
     ve yetki değişikliği yoktur.
- 2. bölüm: append-only migration ile `platform_staff` satırları iptal edilir
     (`revoked_at`), `/admin` rotası kaldırılır; müşteri tarafı etkilenmez.

## Önerilen task kartı: P7.1 — Cael yönetim paneli

- **Bağımlılık:** P3.3 (entitlement), P3.4 (support access, audit), P4.1
  (pilot), P6.3 (marketplace review).
- **Teslimler:** `private.platform_staff` + migration; platform yetki helper'ı
  ve RPC'leri; `/admin` layout'u ve MFA kapısı; müşteri listesi ve detayı;
  plan/limit override arayüzü; pilot sayfasının taşınması; marketplace onayı;
  release gate raporu; destek erişimi akışı; audit görüntüleme.
- **Zorunlu testler:** pgTAP allow/deny (personel olmayan kullanıcı, iptal
  edilmiş personel, süresi dolmuş destek erişimi), sıfır DB ve mevcut DB upgrade
  yolu, birim testleri, `/admin` E2E (MFA'sız erişim reddi, override işlemi
  audit kaydı), axe.
- **Bitiş kriteri:** Hiçbir Cael operasyonu service-role SQL gerektirmez; her
  yönetim işleminin audit kaydı vardır; müşteri panelinde Cael'e özel sayfa
  kalmaz.
