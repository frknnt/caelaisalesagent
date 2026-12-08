export type Notice = { tone: "ok" | "error"; text: string };

export const NOTICES: Record<string, Notice> = {
  draft_saved: {
    tone: "ok",
    text: "Taslak yeni bir form sürümü olarak kaydedildi. Ziyaretçiler yayınlanmış sürümü görmeye devam ediyor.",
  },
  published: {
    tone: "ok",
    text: "Yayınlandı. Yeni oturumlar bu sürümü kullanacak; açık oturumlar mevcut sürümleriyle devam edecek.",
  },
  rolled_back: {
    tone: "ok",
    text: "Geri alındı. Önceki sürüm ve akış tasarımı yeniden yayında.",
  },
  cloned: {
    tone: "ok",
    text: "Şablon bu siteye taslak form olarak kopyalandı. İnceleyip yayınlayın.",
  },
  update_applied: {
    tone: "ok",
    text: "Şablon güncellemesi taslak olarak kaydedildi. Yayınlayana kadar ziyaretçiler için hiçbir şey değişmez.",
  },
  template_submitted: {
    tone: "ok",
    text: "Şablon sürümü kaydedilip tarandı. Durumunu aşağıdan kontrol edin.",
  },
  review_approved: { tone: "ok", text: "Onaylandı. Sürüm artık listeleniyor." },
  review_rejected: {
    tone: "ok",
    text: "Reddedildi. Sürüm listelenmeyecek.",
  },
  canvas_invalid: {
    tone: "error",
    text: "Akış tasarımında sorunlar var (sorun listesini inceleyin). Hiçbir şey kaydedilmedi.",
  },
  invalid_input: { tone: "error", text: "Bazı bilgiler eksik veya geçersiz." },
  name_taken: {
    tone: "error",
    text: "Bu ad zaten kullanılıyor. Başka bir ad seçin.",
  },
  flow_broken_connector: {
    tone: "error",
    text: "Bir araç düğümü eksik, devre dışı, süresi dolmuş veya başka bir siteye ait bağlantıya işaret ediyor. Hiçbir şey değişmedi.",
  },
  flow_dead_end: {
    tone: "error",
    text: "Bir düğüm herhangi bir adıma bağlı değil (çıkmaz). Hiçbir şey değişmedi.",
  },
  flow_unreachable_field: {
    tone: "error",
    text: "Bir koşul hiçbir zaman sağlanamıyor; bu nedenle alanına ulaşılamıyor. Hiçbir şey değişmedi.",
  },
  flow_missing_result_template: {
    tone: "error",
    text: "Sonuç düğümü için bu siteye ait yayınlanmış bir sonuç şablonu gerekir.",
  },
  flow_missing_route: {
    tone: "error",
    text: "Yönlendirme düğümü artık var olmayan bir nitelendirme rotasına işaret ediyor.",
  },
  flow_invalid_layout: {
    tone: "error",
    text: "Akış yerleşimi geçersiz.",
  },
  invalid_conversion_schema: {
    tone: "error",
    text: "Form doğrulanamadı (örneğin bir koşul sonraki bir yanıtı okuyor olabilir). Hiçbir şey değişmedi.",
  },
  draft_conflict: {
    tone: "error",
    text: "Daha yeni bir taslak kaydedilmiş. Sayfayı yenileyip değişikliğinizi yeniden uygulayın.",
  },
  publish_conflict: {
    tone: "error",
    text: "Yalnızca güncel taslak yayınlanabilir.",
  },
  rollback_conflict: {
    tone: "error",
    text: "Bu sürüme geri dönülemez.",
  },
  flow_permission_denied: {
    tone: "error",
    text: "Rolünüz bu değişikliği yapamaz.",
  },
  flow_template_not_available: {
    tone: "error",
    text: "Bu şablon sürümü kullanılamıyor: gizli, engellenmiş veya hâlâ inceleme bekliyor.",
  },
  flow_template_scan_failed: {
    tone: "error",
    text: "Güvenlik taraması bir sorun bulduğu için sürüm onaylanamaz.",
  },
  flow_template_integrity: {
    tone: "error",
    text: "Şablon içeriği parmak iziyle eşleşmediği için kullanılmadı.",
  },
  flow_review_permission_denied: {
    tone: "error",
    text: "Herkese açık şablonları yalnızca Cael pazar inceleyicileri değerlendirebilir.",
  },
  flow_review_own_template: {
    tone: "error",
    text: "İnceleyiciler kendi kuruluşlarına ait şablonları değerlendiremez.",
  },
  flow_review_not_pending: {
    tone: "error",
    text: "Bu sürüm hakkında zaten karar verilmiş.",
  },
  flow_review_note_required: {
    tone: "error",
    text: "3–500 karakterlik bir inceleme notu yazın.",
  },
  flow_update_not_newer: {
    tone: "error",
    text: "Bu sürüm kopyadakinden daha yeni değil.",
  },
  action_failed: {
    tone: "error",
    text: "İşlem başarısız oldu. Hiçbir şey değiştirilmedi.",
  },
};

export function noticeFor(code: string | null): Notice | null {
  return code ? (NOTICES[code] ?? NOTICES.action_failed!) : null;
}
