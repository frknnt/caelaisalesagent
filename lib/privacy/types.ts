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
  { key: "conversation_days", label: "Conversations", min: 30, max: 3650 },
  {
    key: "inactive_visitor_days",
    label: "Inactive visitors",
    min: 30,
    max: 3650,
  },
  {
    key: "analytics_event_days",
    label: "Analytics events",
    min: 32,
    max: 3650,
  },
  { key: "widget_session_days", label: "Widget sessions", min: 1, max: 365 },
  { key: "audit_event_days", label: "Audit events", min: 365, max: 3650 },
  {
    key: "request_record_days",
    label: "Closed data requests",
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
    "Only owners and admins can manage privacy requests.",
  invalid_contact:
    "Enter a valid email address or a phone number with 7 to 15 digits.",
  subject_required: "No visitor or form record matches this contact.",
  conversation_not_found:
    "The conversation was not found in this organization.",
  request_not_pending: "This request can no longer be verified.",
  request_not_verified: "Verify the requester identity first.",
  request_closed: "This request is already closed.",
  request_kind_mismatch: "This action does not match the request type.",
  storage_objects_remaining:
    "Stored files could not be removed, so no database record was erased.",
  export_not_ready: "Download the export once before sharing a link.",
  invalid_link_expiry: "A download link can be valid for at most 7 days.",
  invalid_verification_method: "Choose a verification method.",
  invalid_rejection_reason: "Choose a rejection reason.",
  invalid_support_window: "Support access must last between 1 and 72 hours.",
  not_support_staff: "This user is not on the platform support team.",
  support_access_required: "There is no active support access.",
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
    return "An open request of this type already exists for this person.";
  if (code === "23514") return "A value is outside the allowed range.";
  return "The action could not be completed. No data was changed.";
}
