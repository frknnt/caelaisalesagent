# Known limitations

- P4.1: 100+ gerçek pilot conversation/review kanıtı yok.
- P4.2: gerçek model/API ölçümü ve anonim gerçek veri gate'i yok.
- P4.3: 10 gerçek site, 4 ücretli devam niyeti ve kurulum süresi kanıtı yok.
- P4.4: hosted hesap/secret yapılandırması, gerçek deploy, production restore ve
  gerçek incident exercise yapılmadı. Production kapısı kapalıdır.
- Yerel official logical dump'ta uygulama satır/sayım fingerprint'i eşleşse de
  managed Storage bucket/PGMQ queue ve bazı ACL/default privilege durumları tam
  pgTAP'i geçmedi. Tam Supabase restore prosedürü platform
  restore-to-new-project veya ayrıca doğrulanmış Storage/queue/ACL adımları
  olmadan güvenli sayılmaz.
- Supabase database backup Storage object içeriğini, custom role parolalarını,
  Auth/Realtime/Edge settings ve integrations'ı tek başına geri yüklemez.
- Hukuki metinler avukat onayı bekleyen taslaktır.
- Safari/Firefox, fiziksel cihaz ve fiziksel ekran okuyucu matrisi tamamlanmadı.
- Mevcut UI çalışma ağacında P4.4 dışı, henüz bu task tarafından doğrulanmamış
  kullanıcı değişiklikleri vardır.
