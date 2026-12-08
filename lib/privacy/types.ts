export const REQUEST_KINDS = ["access_export", "erasure"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

export const VERIFICATION_METHODS = [
  "email_confirmation",
  "phone_confirmation",
  "identity_document",
  "account_owner",
] as const;
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];

export const REJECTION_REASONS = [
  "identity_not_verified",
  "duplicate_request",
  "legal_obligation",
  "withdrawn",
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const SUPPORT_REASONS = [
  "incident",
  "configuration_help",
  "data_request",
  "billing_question",
] as const;
export type SupportReason = (typeof SUPPORT_REASONS)[number];

export const RETENTION_FIELDS = [
  { key: "conversation_days", label: "Konuşmalar", min: 30, max: 3650 },
  {
    key: "inactive_visitor_days",
    label: "Etkin olmayan ziyaretçiler",
    min: 30,
    max: 3650,
  },
  {
    key: "analytics_event_days",
    label: "Analiz olayları",
    min: 32,
    max: 3650,
  },
  { key: "widget_session_days", label: "Bileşen oturumları", min: 1, max: 365 },
  { key: "audit_event_days", label: "Denetim olayları", min: 365, max: 3650 },
  {
    key: "request_record_days",
    label: "Kapatılmış veri talepleri",
    min: 365,
    max: 3650,
  },
] as const;
export type RetentionField = (typeof RETENTION_FIELDS)[number]["key"];
export type RetentionPolicy = Record<RetentionField, number>;

export const DEFAULT_RETENTION: RetentionPolicy = {
  conversation_days: 365,
  inactive_visitor_days: 365,
  analytics_event_days: 400,
  widget_session_days: 30,
  audit_event_days: 730,
  request_record_days: 1095,
};

export type CountMap = Record<string, number | boolean>;

export type PrivacyRequest = {
  id: string;
  kind: RequestKind;
  status: "received" | "verified" | "completed" | "rejected";
  receivedAt: string;
  dueAt: string;
  verifiedAt: string | null;
  verificationMethod: string | null;
  completedAt: string | null;
  rejectionReason: string | null;
  subjectCount: number;
  result: CountMap;
};

export type ExportLink = {
  id: string;
  requestId: string;
  expiresAt: string;
  downloadCount: number;
  maxDownloads: number;
  revokedAt: string | null;
};

export type RetentionRun = {
  id: string;
  runKey: string;
  cutoffAt: string;
  completedAt: string;
  counts: CountMap;
};

export type SupportGrant = {
  id: string;
  supportUserId: string;
  reason: string;
  startsAt: string;
  expiresAt: string;
  revokedAt: string | null;
};

export type ConsentRecord = {
  subjectType: string;
  purpose: string;
  textVersion: string;
  granted: boolean;
  source: string;
  recordedAt: string;
};

export type PrivacyOverview = {
  requests: PrivacyRequest[];
  exportLinks: ExportLink[];
  retention: RetentionPolicy;
  retentionCustomized: boolean;
  runs: RetentionRun[];
  supportGrants: SupportGrant[];
  consents: ConsentRecord[];
};

export function toCountMap(value: unknown): CountMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: CountMap = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "number" || typeof item === "boolean")
      result[key] = item;
  }
  return result;
}

const DATABASE_ERRORS: Record<string, string> = {
  privacy_officer_required:
    "Gizlilik taleplerini yalnızca sahipler ve yöneticiler yönetebilir.",
  invalid_contact:
    "Geçerli bir e-posta adresi veya 7–15 haneli telefon numarası girin.",
  subject_required:
    "Bu iletişim bilgisiyle eşleşen ziyaretçi veya form kaydı yok.",
  conversation_not_found: "Konuşma bu kuruluşta bulunamadı.",
  request_not_pending: "Bu talep artık doğrulanamaz.",
  request_not_verified: "Önce talep sahibinin kimliğini doğrulayın.",
  request_closed: "Bu talep zaten kapatılmış.",
  request_kind_mismatch: "Bu işlem talep türüyle eşleşmiyor.",
  storage_objects_remaining:
    "Saklanan dosyalar kaldırılamadığı için hiçbir veritabanı kaydı silinmedi.",
  export_not_ready:
    "Bağlantıyı paylaşmadan önce dışa aktarımı bir kez indirin.",
  invalid_link_expiry: "İndirme bağlantısı en fazla 7 gün geçerli olabilir.",
  invalid_verification_method: "Bir doğrulama yöntemi seçin.",
  invalid_rejection_reason: "Bir ret nedeni seçin.",
  invalid_support_window: "Destek erişimi 1–72 saat sürmelidir.",
  not_support_staff: "Bu kullanıcı platform destek ekibinde değil.",
  support_access_required: "Etkin bir destek erişimi yok.",
};

export function privacyErrorMessage(error: unknown) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : "";
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  if (DATABASE_ERRORS[message]) return DATABASE_ERRORS[message];
  if (code === "23505")
    return "Bu kişi için aynı türde açık bir talep zaten var.";
  if (code === "23514") return "Bir değer izin verilen aralığın dışında.";
  return "İşlem tamamlanamadı. Hiçbir veri değiştirilmedi.";
}
