# Auth e-posta şablonları ve şifre yenileme runbook'u

Karar: [`ADR-20261215-plan-talebi-tek-kurulum-yolu.md`](../decisions/ADR-20261215-plan-talebi-tek-kurulum-yolu.md).

Supabase Auth'un gönderdiği dört e-posta Türkçedir ve repo içindedir:

| Şablon        | Dosya                                   | Ne zaman                                   |
| ------------- | --------------------------------------- | ------------------------------------------ |
| Davet         | `supabase/templates/invite.html`        | Personel müşteri açar veya ekip daveti     |
| Şifre yenile  | `supabase/templates/recovery.html`      | `/forgot-password` formu                   |
| Giriş bağlantı| `supabase/templates/magic_link.html`    | Sihirli bağlantı (şu an arayüzde yok)      |
| E-posta değiş.| `supabase/templates/email_change.html`  | Hesap e-postası değişikliği                |

Şablonlar yalnız `{{ .ConfirmationURL }}`, `{{ .Email }}` ve (e-posta
değişikliğinde) `{{ .NewEmail }}` kullanır; dış görsel veya izleme pikseli yoktur.

## Yerel

`supabase/config.toml` içindeki `[auth.email.template.*]` bölümleri dosyaları
bağlar. Değişiklikten sonra yerel stack'i yeniden başlatın:

```powershell
npx supabase stop
```

```powershell
npx supabase start
```

Gönderilen e-postalar Mailpit'te görünür (`http://127.0.0.1:65424`).

## Production (elle, kullanıcı yapar)

`config.toml` production projesine kendiliğinden gitmez. Her şablon için:

1. Supabase Dashboard → Authentication → Emails → Templates.
2. İlgili şablonu (Invite user, Reset password, Magic link, Change email
   address) açın; konu satırını `config.toml`'daki `subject` ile aynı yapın.
3. Gövdeye repodaki HTML dosyasının tamamını yapıştırıp kaydedin.
4. Authentication → URL Configuration → Redirect URLs listesine
   `https://<uygulama-alanı>/auth/confirm**` ekleyin (davet için
   `/invite/**` zaten olmalı).
5. Kendi adresinize `/forgot-password` üzerinden bir istek gönderip e-postanın
   Türkçe geldiğini ve bağlantının `/auth/set-password` sayfasına indiğini
   doğrulayın.

Alternatif: CLI ile `npx supabase config push --project-ref <ref>` aynı
ayarları gönderir; çalıştırmadan önce `--help` ile güncel bayrakları ve
diff'i kontrol edin, çünkü komut başka auth ayarlarını da günceller.

## Şifre yenileme akışı

1. `/login` → "Şifremi unuttum" → `/forgot-password`.
2. `requestPasswordReset` service client ile `resetPasswordForEmail` çağırır;
   `redirectTo` = `APP_BASE_URL/auth/confirm?next=/app`.
3. Yanıt, hesap olsun olmasın aynıdır ("Bu adresle bir Cael hesabı varsa…");
   log'a e-posta yazılmaz, yalnız hata kodu.
4. Bağlantı `/auth/confirm`'e iner; `LinkSession` oturumu kurar ve
   `type=recovery` olduğu için `/auth/set-password`'a yönlendirir.

## Sorun giderme

- "Bağlantının süresi dolmuş": `/forgot-password`'dan yenisini isteyin.
- `rate_limited`: Supabase'in e-posta sınırı; birkaç dakika bekleyin. Production'da
  özel SMTP olmadan saatlik sınır düşüktür.
- E-posta İngilizce geliyorsa production şablonları yüklenmemiştir (yukarıdaki adımlar).
