# F02 · Bilgi işleme

18 Aralık 2026 · DONE

Otomatik tüketici kurulmadığı ve sağlayıcı iş alınmadan önce oluşturulduğu için
eksik yapılandırma iş kaydına yansımıyordu. İşçi artık önce işi alıyor ve kalıcı
ayar hatasını kaydediyor. Panel bekleyen satırları beş saniyede bir yeniliyor.
Süreye kuyrukta geçen zaman da dahil.

## Chrome sonuçları

İzole yerel Supabase üzerinde klavyeyle metin formu açıldı. Süre, gönderimden
son durumun görünmesine kadar ölçüldü. Test işçiyi çağırmadı ve sayfayı
yenilemedi. Her iş tek denemede bitti ve kaynak taslak kaldı.

| Sağlayıcı         | 375 px                                      | 1440 px                                      | Her kaynak için sonuç                                                  |
| ----------------- | ------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| Yerel MiniLM      | [6,060 sn](screenshots/f02-tei-375.png)     | [5,917 sn](screenshots/f02-tei-1440.png)     | Eğitim tamamlandı, 1 parça ve 384 boyutlu vektör                       |
| Yapılandırılmamış | [5,935 sn](screenshots/f02-missing-375.png) | [6,216 sn](screenshots/f02-missing-1440.png) | Başarısız: sağlayıcı yapılandırılmadı, 0 parça, yeniden deneme düğmesi |

Her iki genişlikte taşma ve axe kontrolleri geçti. Ölçümler küçük metinler ve
hazır model içindir. İlk model indirmesini ve yoğun kuyrukları kapsamaz.

## Yerel kuyruk

İnceleme sırasında altı metin işi bekliyordu. Beşini işçi aldı. Altıncı işin
mesajı arşivlenmişti. Güncel taslak sürümü, sıfır deneme ve etkin mesaj olmadığı
doğrulanarak yalnız bu iş yeniden kuyruğa alındı. Altı işten altı yeni parça
üretildi. Önceden hazır olan bir kaynakla birlikte son durumda yedi hazır
taslak, yedi parça ve sıfır bekleyen iş vardı. Yayın yapılmadı.

## Tekrar çalıştırma

[Yerel modeli başlatın](../../runbooks/KNOWLEDGE_INGESTION.md) ve test için
ayrılmış yerel Supabase dizinini `E2E_SUPABASE_WORKDIR` ile seçin.

```powershell
$env:E2E_INGESTION = "tei"
npm.cmd run test:e2e -- --project=ingestion --workers=1
$env:E2E_INGESTION = "missing"
npm.cmd run test:e2e -- --project=ingestion --workers=1
Remove-Item Env:E2E_INGESTION
```

Lint, typecheck, iki uygulama derlemesi ve 1.127 birim/bileşen testi geçti.
Genel `npm run check` F02 dışındaki 30 dosyanın biçim kontrolünde durdu. SQL
paketinde 1.656 testten 1.655'i geçti. `privacy_data_rights_test.sql` 10. testte
`knowledge_corrections` envanter kaydı eksik. Bilgi işleme ile ilgili altı SQL
paketi geçti. Canlı dağıtım ve ücretli çağrı yapılmadı.

## Mevcut ekran testleri

`npm run test:e2e -- knowledge.spec.ts smoke.spec.ts --workers=1` ile 12 testin
11'i geçti. 320, 375, 768, 1024 ve 1440 px genişliklerinde taşma görülmedi.
Yetki, yayın, yinelenen kaynak ve yeniden deneme kontrolleri geçti. Optimize
edici `zzqx yokboyle` sorgusuna bir parça döndürdü.
`retrieve_approved_knowledge` vektörleri uzaklığa göre sıralıyor ve alt
benzerlik eşiği uygulamıyor. Bu testin sonraki toplu silme adımına ulaşılamadı.
Arama davranışı ve test beklentisi korundu.

## Kapanış kontrolleri (18 Aralık 2026)

E2E çalıştırılmadı, gerçek veya ücretli çağrı yapılmadı.

| Komut                   | Sonuç                               |
| ----------------------- | ----------------------------------- |
| `npm run format:check`  | Geçti                               |
| `npm run lint`          | Geçti                               |
| `npm run typecheck`     | Geçti                               |
| `supabase migration up` | Uygulanacak migration yok           |
| `supabase test db`      | 59 dosya, 1795 testten 1793'ü geçti |

Başarısız iki kontrol `profiles_rls_test.sql` 2 ve 6. Yerel geliştirme
veritabanında gerçek bir "Furkan Toprak" profili olduğu için sıralama beklentisi
bozuluyor. Bu F02 ile ilgisiz, veri kaynaklı bir ortam sorunudur. Aynı dosya
yalıtılmış sıfır kurulumda 18 Aralık F09/F12 kaydında geçmişti.
