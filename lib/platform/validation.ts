import {
  ADDON_METRICS,
  fromDisplayQuantity,
  isTestPlanId,
  parseLira,
  type AddonMetric,
} from "@/lib/billing/catalog";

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
  credits: "Yanıt kredisi",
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
  platform_customer_name_invalid: "Müşteri adını 2-120 karakterle yazın.",
  platform_customer_slug_invalid:
    "Kısa ad yalnız küçük harf, rakam ve tire içerebilir.",
  platform_customer_slug_taken: "Bu kısa ad başka bir müşteride kullanılıyor.",
  platform_customer_email_invalid: "Sahibin e-posta adresini kontrol edin.",
  platform_subscription_not_pending:
    "Bu müşterinin planı zaten etkin; değiştirmek için Plan değiştir bölümünü kullanın.",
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
  platform_plan_invalid: "Plan bilgilerini kontrol edin.",
  platform_plan_not_found: "Plan bulunamadı.",
  platform_plan_price_required:
    "Planı sitede yayınlamadan önce bir fiyat kaydedin.",
  platform_price_invalid: "Fiyatı kontrol edin.",
  platform_price_unchanged: "Bu plan zaten bu fiyatta.",
  platform_limits_invalid: "Limit değerlerini kontrol edin.",
  platform_addon_invalid: "Ek paket bilgilerini kontrol edin.",
  platform_addon_cap_invalid: "Üst sınır 0 ile 100 arasında olmalı.",
  platform_decision_invalid: "Onayla veya reddet seçin.",
  platform_purchase_not_pending: "Bu alım artık onay beklemiyor.",
  platform_purchase_not_invoiceable:
    "Bu alım faturalanamaz: onaylı değil ya da zaten faturalandı.",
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

// Plans and add-ons (P7.2) ------------------------------------------------

export const planIdPattern = /^[a-z][a-z0-9_-]{1,39}$/;
export const addonKeyPattern = /^[a-z][a-z0-9_]{1,39}$/;
export const MAX_FEATURES = 12;

function withReason<T>(
  form: FormData,
  errors: FieldErrors,
  value: T,
): Parsed<T & { reasonCode: ReasonCode; justification: string }> {
  const reason = parseJustification(form);
  if (!reason.ok) Object.assign(errors, reason.errors);
  if (Object.keys(errors).length || !reason.ok) return { ok: false, errors };
  return { ok: true, value: { ...value, ...reason.value } };
}

function optionalInteger(
  form: FormData,
  key: string,
  errors: FieldErrors,
  min: number,
  max: number,
  message: string,
) {
  const raw = text(form, key);
  if (!raw) return null;
  const value = /^\d{1,6}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!(value >= min && value <= max)) {
    errors[key] = message;
    return null;
  }
  return value;
}

export type PlanInput = {
  planId: string;
  name: string;
  audience: string;
  description: string;
  features: string[];
  visibility: "public" | "hidden";
  recommended: boolean;
  sortOrder: number;
  trialDays: number | null;
  active: boolean;
};

/** Features are one per line; empty lines are dropped. */
export function parsePlan(
  form: FormData,
): Parsed<PlanInput & { reasonCode: ReasonCode; justification: string }> {
  const errors: FieldErrors = {};
  const planId = text(form, "planId").toLowerCase();
  if (!planIdPattern.test(planId))
    errors.planId =
      "Kısa ad küçük harfle başlamalı; harf, rakam, - ve _ içerebilir (2-40).";
  const name = text(form, "name");
  if (name.length < 2 || name.length > 80)
    errors.name = "Plan adı 2-80 karakter olmalı.";
  const audience = text(form, "audience");
  if (audience.length > 120) errors.audience = "En fazla 120 karakter.";
  const description = text(form, "description");
  if (description.length > 300) errors.description = "En fazla 300 karakter.";
  const features = text(form, "features")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (features.length > MAX_FEATURES)
    errors.features = `En fazla ${MAX_FEATURES} özellik yazın.`;
  else if (features.some((feature) => feature.length > 120))
    errors.features = "Her özellik en fazla 120 karakter olabilir.";
  const visibility = text(form, "visibility");
  if (visibility !== "public" && visibility !== "hidden")
    errors.visibility = "Görünürlük seçin.";
  else if (visibility === "public" && isTestPlanId(planId))
    errors.visibility = "Test planları herkese açık yayınlanamaz.";
  const sortOrder =
    optionalInteger(
      form,
      "sortOrder",
      errors,
      0,
      10000,
      "0-10000 arası bir sıra girin.",
    ) ?? 100;
  const trialDays = optionalInteger(
    form,
    "trialDays",
    errors,
    1,
    90,
    "Deneme süresi 1-90 gün olmalı.",
  );
  return withReason(form, errors, {
    planId,
    name,
    audience,
    description,
    features,
    visibility: visibility as PlanInput["visibility"],
    recommended: form.get("recommended") === "on",
    sortOrder,
    trialDays,
    active: form.get("active") !== "off",
  });
}

export function parsePrice(form: FormData): Parsed<{
  planId: string;
  monthlyKurus: number;
  annualKurus: number | null;
  reasonCode: ReasonCode;
  justification: string;
}> {
  const errors: FieldErrors = {};
  const planId = text(form, "planId");
  if (!planIdPattern.test(planId)) errors.planId = "Plan bulunamadı.";
  const monthlyKurus = parseLira(text(form, "monthly"));
  if (monthlyKurus === null)
    errors.monthly = "Aylık fiyatı TL olarak girin (ör. 1.500 veya 1500,50).";
  const annualRaw = text(form, "annual");
  const annualKurus = annualRaw ? parseLira(annualRaw) : null;
  if (annualRaw && annualKurus === null)
    errors.annual = "Yıllık fiyatı TL olarak girin ya da boş bırakın.";
  return withReason(form, errors, {
    planId,
    monthlyKurus: monthlyKurus ?? 0,
    annualKurus,
  });
}

export type PlanLimitInput = Record<
  string,
  { soft_limit: number | null; hard_limit: number | null; grace_amount: number }
>;

/**
 * One row per metric: soft_<metric>, hard_<metric>, grace_<metric>. Empty
 * soft/hard means unlimited. Storage is entered in GB.
 */
export function parsePlanLimits(form: FormData): Parsed<{
  planId: string;
  limits: PlanLimitInput;
  reasonCode: ReasonCode;
  justification: string;
}> {
  const errors: FieldErrors = {};
  const planId = text(form, "planId");
  if (!planIdPattern.test(planId)) errors.planId = "Plan bulunamadı.";
  const limits: PlanLimitInput = {};
  for (const metric of Object.keys(entitlementMetrics)) {
    const read = (prefix: string) => {
      const raw = text(form, `${prefix}_${metric}`).replace(",", ".");
      if (!raw) return null;
      const value = Number(raw);
      if (!/^\d+(\.\d+)?$/.test(raw) || !Number.isFinite(value)) {
        errors[`${prefix}_${metric}`] = "Sıfır veya pozitif bir sayı girin.";
        return null;
      }
      const stored = fromDisplayQuantity(metric, value);
      if (!Number.isSafeInteger(stored)) {
        errors[`${prefix}_${metric}`] = "Tam sayı girin.";
        return null;
      }
      return stored;
    };
    const soft = read("soft");
    const hard = read("hard");
    const grace = read("grace") ?? 0;
    if (planId === "manual_default" && hard === null)
      errors[`hard_${metric}`] ??= "İç planda sert limit zorunludur.";
    if (soft !== null && hard !== null && soft > hard)
      errors[`soft_${metric}`] = "Uyarı limiti sert limitten büyük olamaz.";
    limits[metric] = {
      soft_limit: soft,
      hard_limit: hard,
      grace_amount: grace,
    };
  }
  return withReason(form, errors, { planId, limits });
}

export type AddonInput = {
  key: string;
  title: string;
  detail: string;
  metric: AddonMetric;
  quantity: number;
  priceKurus: number;
  active: boolean;
  sortOrder: number;
};

export function parseAddon(
  form: FormData,
): Parsed<AddonInput & { reasonCode: ReasonCode; justification: string }> {
  const errors: FieldErrors = {};
  const key = text(form, "key").toLowerCase();
  if (!addonKeyPattern.test(key))
    errors.key = "Kısa ad küçük harfle başlamalı; harf, rakam ve _ (2-40).";
  const title = text(form, "title");
  if (title.length < 2 || title.length > 80)
    errors.title = "Ad 2-80 karakter olmalı.";
  const detail = text(form, "detail");
  if (detail.length > 200) errors.detail = "En fazla 200 karakter.";
  const metric = text(form, "metric");
  if (!(ADDON_METRICS as readonly string[]).includes(metric))
    errors.metric = "Hangi limiti artıracağını seçin.";
  const rawQuantity = text(form, "quantity").replace(",", ".");
  const display = Number(rawQuantity);
  const quantity = fromDisplayQuantity(metric, display);
  if (
    !/^\d+(\.\d+)?$/.test(rawQuantity) ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1
  )
    errors.quantity = "Pozitif bir miktar girin.";
  const priceKurus = parseLira(text(form, "price"));
  if (priceKurus === null) errors.price = "Fiyatı TL olarak girin.";
  const sortOrder =
    optionalInteger(
      form,
      "sortOrder",
      errors,
      0,
      10000,
      "0-10000 arası bir sıra girin.",
    ) ?? 100;
  return withReason(form, errors, {
    key,
    title,
    detail,
    metric: metric as AddonMetric,
    quantity,
    priceKurus: priceKurus ?? 0,
    active: form.get("active") === "on",
    sortOrder,
  });
}

export function parseAddonCap(form: FormData): Parsed<{
  cap: number;
  reasonCode: ReasonCode;
  justification: string;
}> {
  const errors: FieldErrors = {};
  const cap = optionalInteger(
    form,
    "cap",
    errors,
    0,
    100,
    "0 ile 100 arasında bir sayı girin.",
  );
  if (cap === null && !errors.cap) errors.cap = "Bir sayı girin.";
  return withReason(form, errors, { cap: cap ?? 0 });
}
