# Plan kataloğu ve abonelik kontrolü

15 Aralık 2026 tarihinde sistem testinin 5 ve 6. maddeleri için yerel doğrulama
yapıldı.

| Kontrol              | Sonuç                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mevcut yerel DB      | Plan değişikliği, fiyat ve ek paket, müşteri açma için 109/109 pgTAP geçti.                                                                                                                                                                                   |
| Ayrı sıfır DB        | Migration ve seed başarılı. 52 dosyada 1655/1656 geçti. Yalnız `privacy_data_rights_test.sql` 10. kontrolünde `knowledge_corrections` kişisel veri envanterinde eksik.                                                                                        |
| ESLint ve TypeScript | `npm run lint` ve `npm run typecheck` geçti.                                                                                                                                                                                                                  |
| Vitest               | `npm run test` ile 93 dosyada 1090/1090 geçti. Widget gzip boyutu 6131 bayt.                                                                                                                                                                                  |
| Playwright           | Standart ve test derlemeleriyle 16/16 geçti. Admin panelinde plan oluşturma ve yayınlama, fiyatın sitede ve panelde eşleşmesi, klavyeyle plan talep etme, geri çekme, ek paket fiyat onayı, boş katalog, kota yarışı, üyelik ve giriş kontrolleri doğrulandı. |
| Genel kontrol        | `npm run check` diğer çalışma dosyalarındaki Prettier farklarında durdu. Tek başına ağ kısıtlı derleme Google Fonts'a erişemedi. E2E çalıştırıcısının iki üretim derlemesi geçti.                                                                             |

## Ekranlar

- [Planlar, 375 px](../assistant-line/plans-ecommerce-375.png) ve
  [1440 px](../assistant-line/plans-ecommerce-1440.png)
- [Abonelik, 375 px](../P3.3/screenshots/billing-375.png) ve
  [1440 px](../P3.3/screenshots/billing-1440.png)
- [Yönetim panelinde plan](../admin-panel/plan-1440.png) ve
  [ek paket onayı](../admin-panel/addon-confirm-1440.png)

## Takip edilecek bulgular

- Mevcut sınırsız abonelikler ve iç plan için yeni bir kota kararı alınmadı.
  Ajans kopyalarını personel ayrı ayrı etkinleştirir.
- Davet e-postasının Türkçeleştirilmesi ve girişte şifre sıfırlama bağlantısı
  açık.
- Önceki raporun 7–13. maddeleri, dört orta/düşük bulgu, ses bağlantısı ve eski
  kurulum testleri bu turda kapatılmadı.
- Yerel ana veritabanındaki eski yarış testi kayıtları silinmedi. Yeni yarış
  testi ayrı, geçici veritabanında çalıştırıldı.
