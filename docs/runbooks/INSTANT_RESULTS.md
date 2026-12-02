# Instant Result yayin ve teslim runbook'u

Karar:
[`ADR-20261202-instant-result-template-system.md`](../decisions/ADR-20261202-instant-result-template-system.md).

## Template yayinlama

1. Site icin `save_result_template_draft` RPC'si ile draft kaydedin. Anahtar
   `a-z`, rakam, `_` ve `-` ile sinirlidir.
2. Input allowlist'inde email, phone, name, address veya kimlik alani
   bulunmadigini; section sirasi, kaynak/varsayim dili ve disclaimer'i insan
   olarak inceleyin.
3. Yalniz incelenen draft ID'sini `publish_result_template_version` ile
   yayinlayin. Draft runtime sonucunu etkilemez.
4. P2.4 `widget_triggers.result_template_key` degerini yayinlanmis template
   anahtariyla ve yayinlanmis conversion schema ile esleyin.

Ilk pack anahtarlari:

- `agency-readiness`
- `manufacturer-fit`
- `education-path`

## Runtime ve olay kontrolu

- Sonucun `instant_results.session_id`, `template_version_id` ve
  `structure_hash` alanlarini birlikte kontrol edin. Ayni session/template icin
  birden cok satir olmamalidir.
- Eksik input varsayim olarak gorunur; uydurulmus deger olmamalidir. Riskli
  saglik/hukuk/finans istegi `unsafe_claim_blocked` ile 422 doner.
- Provider timeout/refusal durumunda deterministik section'lar korunur. Sonuc
  olusmasa bile tamamlanmis form geri alinmaz; UI guvenli hata gosterir.
- Share kaydinda ham token yoktur. `expires_at`, `revoked_at` ve token hash'i
  incelenir. Public paylasim sayfasinda session ID bulunmamalidir.
- Email delivery kaydi yalniz recipient hash ve `requested_result_email` consent
  kanitini tasir; ham adres veya pazarlama izni tutulmaz.

## Guvenli durdurma ve geri alma

- Yeni uretimi durdurmak icin ilgili template'i yeni append-only migration ile
  unpublished/disabled duruma tasiyin veya service RPC execute grant'ini geri
  cekin. Gecmis sonuclari sessizce degistirmeyin.
- Supheli share'i `revoked_at=now()` ile iptal edin. Token'i log'a veya destek
  kaydina kopyalamayin.
- PII suphelerinde result input snapshot'i, delivery tablosu ve uygulama
  loglarini inceleyin; ham form cevabi zaten conversion session'da kendi
  retention politikasina tabidir.
