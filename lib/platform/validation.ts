/**
 * Input rules for platform writes. The database checks the same rules; these
 * give the panel a readable error before the round trip.
 */

export const reasonCodes = {
  CUSTOMER_REQUEST: "Müşteri talebi",
  CAMPAIGN: "Kampanya / dönemsel ihtiyaç",
  UPGRADE: "Plan yükseltme",
  DOWNGRADE: "Plan düşürme",
  SALES_AGREEMENT: "Satış anlaşması",
  PILOT_PROGRAM: "Pilot programı",
  INCIDENT: "Olay / hata düzeltme",
  ABUSE_PREVENTION: "Kötüye kullanım önlemi",
  POLICY_REVIEW: "Politika incelemesi",
  WORK_COMPLETED: "İş tamamlandı",
} as const;
export type ReasonCode = keyof typeof reasonCodes;

export const entitlementMetrics = {
  agent: "Asistan",
  site: "Site",
  message: "Mesaj (dönem)",
  ingestion: "Bilgi işleme (dönem)",
  storage: "Depolama",
  seat: "Kullanıcı",
  connector: "Bağlantı",
  llm_cost_micros: "Model maliyeti (mikro USD)",
} as const;
export type EntitlementMetric = keyof typeof entitlementMetrics;

export const pilotStatuses = {
  planned: "Planlandı",
  onboarding: "Kurulumda",
  live: "Canlı",
  paused: "Duraklatıldı",
  churned: "Ayrıldı",
} as const;
export type PilotStatus = keyof typeof pilotStatuses;

export const JUSTIFICATION_MIN = 10;
export const JUSTIFICATION_MAX = 500;

export type FieldErrors = Partial<Record<string, string>>;
export type Parsed<T> =
  { ok: true; value: T } | { ok: false; errors: FieldErrors };

const has = <T extends object>(
  map: T,
  key: string,
): key is Extract<keyof T, string> =>
  Object.prototype.hasOwnProperty.call(map, key);

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Reason code and written justification, required by every platform write. */
export function parseJustification(form: FormData): Parsed<{
  reasonCode: ReasonCode;
  justification: string;
}> {
  const errors: FieldErrors = {};
  const reasonCode = text(form, "reasonCode");
  const justification = text(form, "justification");
  if (!has(reasonCodes, reasonCode))
    errors.reasonCode = "Bir gerekçe türü seçin.";
  if (justification.length < JUSTIFICATION_MIN)
    errors.justification = `Gerekçeyi en az ${JUSTIFICATION_MIN} karakterle yazın.`;
  else if (justification.length > JUSTIFICATION_MAX)
    errors.justification = `Gerekçe en fazla ${JUSTIFICATION_MAX} karakter olabilir.`;
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: { reasonCode: reasonCode as ReasonCode, justification },
  };
}

function limit(form: FormData, key: string, errors: FieldErrors) {
  const raw = text(form, key);
  if (!raw) return null;
  if (!/^\d{1,15}$/.test(raw)) {
    errors[key] = "Sıfır veya pozitif bir tam sayı girin.";
    return null;
  }
  return Number(raw);
}

export type OverrideInput = {
  metric: EntitlementMetric;
  softLimit: number | null;
  hardLimit: number | null;
  graceAmount: number | null;
  expiresAt: string | null;
  reasonCode: ReasonCode;
  justification: string;
};

export function parseOverride(
  form: FormData,
  now = new Date(),
): Parsed<OverrideInput> {
  const errors: FieldErrors = {};
  const metric = text(form, "metric");
  if (!has(entitlementMetrics, metric)) errors.metric = "Bir limit seçin.";
  const softLimit = limit(form, "softLimit", errors);
  const hardLimit = limit(form, "hardLimit", errors);
  const graceAmount = limit(form, "graceAmount", errors);
  if (
    !errors.softLimit &&
    !errors.hardLimit &&
    !errors.graceAmount &&
    softLimit === null &&
    hardLimit === null &&
    graceAmount === null
  )
    errors.hardLimit = "En az bir limit değeri girin.";
  if (softLimit !== null && hardLimit !== null && softLimit > hardLimit)
    errors.softLimit = "Uyarı limiti sert limitten büyük olamaz.";
  let expiresAt: string | null = null;
  const expires = text(form, "expiresOn");
  if (expires) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(expires)
      ? new Date(`${expires}T23:59:59Z`)
      : null;
    if (!date || Number.isNaN(date.getTime()) || date <= now)
      errors.expiresOn = "Bitiş tarihi bugünden sonra olmalı.";
    else expiresAt = date.toISOString();
  }
  const reason = parseJustification(form);
  if (!reason.ok) Object.assign(errors, reason.errors);
  if (Object.keys(errors).length || !reason.ok) return { ok: false, errors };
  return {
    ok: true,
    value: {
      metric: metric as EntitlementMetric,
      softLimit,
      hardLimit,
      graceAmount,
      expiresAt,
      ...reason.value,
    },
  };
}

/** Maps database error messages to panel copy. Unknown errors stay generic. */
const databaseErrors: Record<string, string> = {
  platform_access_denied: "Rolünüz bu işlemi yapamaz.",
  platform_mfa_required: "Bu işlem için iki adımlı doğrulama gerekli.",
  platform_justification_required: `Gerekçeyi en az ${JUSTIFICATION_MIN} karakterle yazın.`,
  platform_reason_invalid: "Geçerli bir gerekçe türü seçin.",
  platform_plan_unchanged: "Müşteri zaten bu planda.",
  platform_override_not_found: "Bu limit için etkin bir değişiklik yok.",
  platform_organization_not_found: "Müşteri bulunamadı.",
  platform_pilot_status_unchanged: "Pilot zaten bu durumda.",
  platform_grant_inactive: "Bu erişim zaten sona ermiş.",
  billing_provider_owned:
    "Bu aboneliği ödeme sağlayıcısı yönetiyor; plan buradan değiştirilemez.",
  billing_plan_invalid: "Plan geçerli değil.",
  entitlement_override_invalid: "Limit değerlerini kontrol edin.",
  flow_review_own_template:
    "Üyesi olduğunuz bir müşterinin şablonunu onaylayamazsınız.",
  flow_review_not_pending: "Bu sürüm artık onay beklemiyor.",
  flow_template_scan_failed:
    "Güvenlik taraması bulgu verdiği için onaylanamaz.",
  flow_template_integrity: "Şablon içeriği değişmiş; onaylanamaz.",
  support_access_required: "Bu müşteri için etkin bir destek erişiminiz yok.",
};

export function platformErrorMessage(
  message: string | undefined | null,
): string {
  const known =
    message && has(databaseErrors, message) ? databaseErrors[message] : null;
  return known ?? "İşlem tamamlanamadı. Değerleri kontrol edip tekrar deneyin.";
}

/** Only panel paths survive as a post-MFA destination. */
export function safeAdminNext(value: unknown) {
  return typeof value === "string" &&
    /^\/admin(\/[A-Za-z0-9/_?=&.-]*)?$/.test(value) &&
    !value.startsWith("/admin/mfa") &&
    !value.includes("..")
    ? value
    : "/admin";
}
