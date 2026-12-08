export const contactTopics = [
  { id: "demo", label: "Demo planlama" },
  { id: "sales", label: "Fiyatlar ve planlar" },
  { id: "integration", label: "Entegrasyonlar" },
  { id: "security", label: "Güvenlik" },
  { id: "support", label: "Destek" },
  { id: "careers", label: "Kariyer" },
  { id: "general", label: "Başka bir konu" },
] as const;

export type ContactTopic = (typeof contactTopics)[number]["id"];

export const trialChannels = [
  { id: "web", label: "Web sitesi sohbeti" },
  { id: "messaging", label: "Mesajlaşma" },
  { id: "email", label: "E-posta" },
] as const;

export type TrialChannel = (typeof trialChannels)[number]["id"];

/** Change the version whenever the consent wording changes. */
export const marketingConsent = {
  purpose: "product_updates",
  version: "2026-12-04.1",
  text: "Ara sıra ürün güncellemelerini e-postayla almak istiyorum. İstediğim zaman vazgeçebilirim.",
} as const;

export type LeadField = "name" | "email" | "company" | "topic" | "message";

export type LeadFieldErrors = Partial<Record<LeadField, string>>;

export interface LeadRequest {
  kind: "trial" | "contact";
  name: string;
  email: string;
  company: string;
  topic: ContactTopic | null;
  message: string;
  agentMode: string;
  channel: TrialChannel | null;
  marketingConsent: boolean;
}

export type LeadValidation =
  | { ok: true; value: LeadRequest }
  | { ok: false; fieldErrors: LeadFieldErrors };

type LeadInput = Pick<FormData, "get">;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function text(input: LeadInput, key: string, max: number) {
  const value = input.get(key);
  return typeof value === "string" ? value.trim().slice(0, max + 1) : "";
}

export function isContactTopic(value: unknown): value is ContactTopic {
  return contactTopics.some((topic) => topic.id === value);
}

function isTrialChannel(value: unknown): value is TrialChannel {
  return trialChannels.some((channel) => channel.id === value);
}

export function validateLead(
  input: LeadInput,
  agentModeIds: readonly string[],
): LeadValidation {
  const kind = input.get("kind") === "trial" ? "trial" : "contact";
  const name = text(input, "name", 120);
  const email = text(input, "email", 254).toLowerCase();
  const company = text(input, "company", 160);
  const message = text(input, "message", 4000);
  const topic = input.get("topic");
  const agentMode = text(input, "agentMode", 60);
  const channel = input.get("channel");
  const fieldErrors: LeadFieldErrors = {};

  if (!name) fieldErrors.name = "Adınızı girin.";
  else if (name.length > 120)
    fieldErrors.name = "Adınız için en fazla 120 karakter kullanın.";

  if (!email) fieldErrors.email = "İş e-postanızı girin.";
  else if (email.length > 254 || !EMAIL.test(email))
    fieldErrors.email = "ad@sirket.com gibi bir e-posta adresi girin.";

  if (kind === "trial" && !company)
    fieldErrors.company = "Şirket adınızı girin.";
  else if (company.length > 160)
    fieldErrors.company = "Şirket adı için en fazla 160 karakter kullanın.";

  if (kind === "contact" && !isContactTopic(topic))
    fieldErrors.topic = "Ne hakkında konuşmak istediğinizi seçin.";

  if (kind === "contact" && topic !== "demo" && !message)
    fieldErrors.message = "Yardımcı olabilmemiz için kısa bir mesaj yazın.";
  else if (message.length > 4000)
    fieldErrors.message = "Mesajınız için en fazla 4.000 karakter kullanın.";

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  return {
    ok: true,
    value: {
      kind,
      name,
      email,
      company,
      topic: kind === "contact" && isContactTopic(topic) ? topic : null,
      message,
      agentMode: agentModeIds.includes(agentMode) ? agentMode : "",
      channel: kind === "trial" && isTrialChannel(channel) ? channel : null,
      marketingConsent: input.get("marketingConsent") === "on",
    },
  };
}

export function buildLeadPayload(
  lead: LeadRequest,
  context: { source: string; submittedAt: string },
) {
  return {
    ...lead,
    source: context.source,
    submittedAt: context.submittedAt,
    // Consent is recorded either way, so "not granted" is explicit.
    marketingConsent: {
      granted: lead.marketingConsent,
      purpose: marketingConsent.purpose,
      textVersion: marketingConsent.version,
      timestamp: context.submittedAt,
      source: context.source,
    },
  };
}
