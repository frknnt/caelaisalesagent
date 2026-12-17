/** Subscription status names shown to Cael staff. */
export const subscriptionLabels: Record<string, string> = {
  pending: "Plan bekliyor",
  active: "Aktif",
  grace: "Ek süre",
  paused: "Duraklatıldı",
  cancelled: "İptal",
};

/** Cael log action names. */
export const actionLabels: Record<string, string> = {
  "platform.plan_changed": "Plan değişti",
  "platform.customer_created": "Müşteri açıldı",
  "platform.subscription_activated": "Plan atandı ve etkinleşti",
  "platform.plan_request_decided": "Plan talebi karara bağlandı",
  "platform.entitlement_override_set": "Limit değişti",
  "platform.entitlement_override_revoked": "Özel limit kaldırıldı",
  "platform.pilot_status_changed": "Pilot durumu değişti",
  "platform.template_reviewed": "Şablon incelendi",
  "platform.support_grant_ended": "Destek erişimi kapatıldı",
  "platform.staff_granted": "Personel yetkisi verildi",
  "platform.staff_revoked": "Personel yetkisi kaldırıldı",
};
