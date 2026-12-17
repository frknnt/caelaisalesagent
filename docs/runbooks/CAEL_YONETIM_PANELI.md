# Cael yönetim paneli (`/admin`)

Cael ekibinin müşterileri yönettiği ayrı panel. Müşteri panelinden (`/app`)
tamamen ayrıdır; müşteri rolleri burada hiçbir şey açmaz. Karar:
`docs/decisions/ADR-20261207-musteri-paneli-ve-cael-yonetim-paneli.md`.

## Roller

| Rol                | Açtığı bölümler                                              | Yazma                                                                 |
| ------------------ | ------------------------------------------------------------ | --------------------------------------------------------------------- |
| `platform_admin`   | Hepsi                                                        | Plan, limit, pilot durumu, şablon onayı, her destek erişimini kapatma |
| `platform_support` | Müşteriler, Pilot, Yayın kapısı, Destek erişimi, İşlem kaydı | Pilot durumu, kendi destek erişimini kapatma                          |
| `platform_billing` | Müşteriler, İşlem kaydı                                      | Plan, limit                                                           |

Her platform RPC'si etkin personel satırı, etkin oturum ve **MFA (AAL2)** ister.
Personel olmayan kullanıcı `/admin` altında 404 görür.

## Personel ekleme ve çıkarma

Panelden personel eklenemez. Operatör makinesinde service-role anahtarıyla:

```powershell
node --env-file=.env.local scripts/platform-staff.mjs grant kisi@caeldigital.com platform_support "Destek ekibine katıldı"
```

```powershell
node --env-file=.env.local scripts/platform-staff.mjs revoke kisi@caeldigital.com "Ekipten ayrıldı"
```

- Kişinin önce normal bir hesabı olmalıdır (kayıt olur, `/login` ile girer).
- İlk `/admin` girişinde `/admin/mfa` doğrulayıcı uygulaması kurdurur; sonraki
  girişlerde kod sorar.
- Ekleme ve çıkarma `private.platform_admin_actions` içine `operator` olarak
  yazılır ve Personel sayfasında görünür.

## Gerekçe ve denetim

Her yazma işlemi gerekçe türü (`CUSTOMER_REQUEST`, `UPGRADE` …) ve en az 10
karakterlik yazılı gerekçe ister.

- `private.platform_admin_actions`: personel, rol, müşteri, işlem, gerekçe,
  önce/sonra değeri. Append-only; güncelleme ve silme tetikleyiciyle reddedilir.
  Panelde İşlem kaydı sayfası (yönetici hepsini, diğer roller kendi işlemlerini
  görür).
- `public.audit_events`: müşterinin kendi denetim kaydında `platform.*` işlemi,
  işlemi yapan kişi ve gerekçe türü görünür. Yazılı gerekçe ve önce/sonra
  değerleri müşteriye gösterilmez (metadata kuralı serbest metne izin vermez).

## Müşteri verisine erişim

- Müşteri listesi ve detayı yalnız metadata gösterir: plan, kullanım, limit,
  site, alan adı, rol başına üye sayısı. E-posta, konuşma içeriği, lead ve
  ziyaretçi bilgisi gösterilmez.
- Konuşma içeriği yalnız müşterinin Gizlilik sayfasından verdiği destek
  erişimiyle (en fazla 72 saat) açılır. Personel, Destek erişimi sayfasındaki
  **destek kimliğini** müşteriye iletir; müşteri bu kimlikle erişim verir.
- Erişim açıkken Destek erişimi sayfası müşterinin konuşma listesini gösterir;
  her konuşma okuması `support.conversation_read` olarak müşterinin denetim
  kaydına yazılır. İş bitince erişim panelden erken kapatılır.

## Plan talepleri ve etkinleştirme

- Yeni müşteri ve ajans şablonundan kopyalanan her alan plan bekler. Kurulum ve
  önizleme açıktır. Canlı yanıt için her alana ayrı plan atayın.
- Müşteri sahibi veya yöneticisi Planlar sayfasından yayımlanmış bir plan talep
  edebilir. Talep, personel kararına kadar aboneliği değiştirmez. Personel
  müşteri detayında gerekçe ile onaylar veya reddeder.
- Standart fiyatları ve limitleri Planlar ve fiyatlar ekranında kontrol edin.
  Sıfır fiyat “Özel teklif” olarak görünür. İç plan `manual_default` dokuz
  metrikte sert limit gerektirir. [F06 geçiş notuna](../evidence/F06/README.md)
  bakın. Müşteri bunu “Özel plan” olarak görür. Gizli planları ve iç planı
  herkese açık katalog için kullanmayın.
- Müşterinin mevcut fiyatını ve dönemlik ek paketlerini müşteri detayından
  kontrol edin. Güncel liste fiyatı önceki aboneliğin fiyatını değiştirmez.

## Sınırlar ve açık işler

- Pilot veri girişi (temel metrikler, onaylar, görüşmeler, haftalık inceleme)
  hâlâ müşteri tarafındaki `/app/pilot` sayfasındadır (menüde yok, URL ile
  açılır). Yönetim panelindeki Pilot sayfası tüm müşterilerin pilot portföyünü
  ve durum değişikliğini gösterir. Veri girişinin taşınması pilot tablolarına ve
  analitik olaylarına platform okuma yetkisi gerektirir; ayrı güvenlik kararıyla
  yapılacak.
- Destek erişimi "talep" akışı yok; müşteri erişimi kendisi verir.
- Müşteri listesi en yeni 200 müşteriyi gösterir; fazlası için arama kullanılır.

## Geri alma

- Personel: `platform-staff.mjs revoke` (satır silinmez, `revoked_at` dolar).
- Panel: `/admin` rota ağacı kaldırılır; yeni migration ile `platform_*`
  fonksiyonları kaldırılır. Müşteri tarafı etkilenmez; genişletilen
  `has_support_access`, `grant_support_access` ve `is_marketplace_reviewer` eski
  tablolarla çalışmaya devam eder.
