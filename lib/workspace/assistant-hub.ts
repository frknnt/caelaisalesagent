/**
 * The agent workspace: shortcuts to the pages that already exist
 * (settings, knowledge, analytics, inbox, forms, publish, data) and an
 * overview with a to-do list and last-7-days counts from real records.
 */

export const agentTabKeys = [
  "overview",
  "settings",
  "appearance",
  "knowledge",
  "analytics",
  "inbox",
  "forms",
  "publish",
  "data",
] as const;
export type AgentTabKey = (typeof agentTabKeys)[number];

export type AgentTab = { key: AgentTabKey; label: string; href: string };

export function agentTabs({
  siteId,
  hasWizardSetup,
  canSeeData,
}: {
  siteId: string;
  hasWizardSetup: boolean;
  canSeeData: boolean;
}): AgentTab[] {
  const site = `site=${encodeURIComponent(siteId)}`;
  const tabs: AgentTab[] = [
    { key: "overview", label: "Genel bakış", href: `/app/assistant?${site}` },
    { key: "settings", label: "Ayarlar", href: `/app/agent?${site}` },
    { key: "appearance", label: "Görünüm", href: `/app/appearance?${site}` },
    { key: "knowledge", label: "Bilgi", href: `/app/knowledge?${site}` },
    { key: "analytics", label: "Analiz", href: "/app/analytics" },
    { key: "inbox", label: "Gelen kutusu", href: "/app/inbox" },
    { key: "forms", label: "Formlar", href: `/app/conversions?${site}` },
    {
      key: "publish",
      label: "Test et ve yayınla",
      href: hasWizardSetup
        ? `/app/setup?${site}&step=launch`
        : "/app/onboarding",
    },
  ];
  if (canSeeData)
    tabs.push({ key: "data", label: "Veri ve silme", href: "/app/privacy" });
  return tabs;
}

export type AgentStatus = "live" | "draft" | "stopped" | "none";

export function agentStatus(
  agent: {
    published_version_id: string | null;
    draft_version_id: string | null;
    emergency_stop: boolean;
    operation_mode: string;
  } | null,
): AgentStatus {
  if (!agent || (!agent.published_version_id && !agent.draft_version_id))
    return "none";
  if (agent.emergency_stop || agent.operation_mode === "off") return "stopped";
  return agent.published_version_id ? "live" : "draft";
}

export const agentStatusLabels: Record<AgentStatus, string> = {
  live: "Yayında",
  draft: "Taslak",
  stopped: "Durduruldu",
  none: "Kurulmadı",
};

export type HubFacts = {
  siteId: string;
  status: AgentStatus;
  approvedSources: number;
  pendingSources: number;
  verifiedDomain: boolean;
  installed: boolean;
  hasConversations: boolean;
  platformName: string | null;
};

export type Todo = {
  key: string;
  title: string;
  detail: string;
  action: string;
  href: string;
};

/** Only what is still open, in the order it unblocks the next step. */
export function openTodos(facts: HubFacts): Todo[] {
  const site = `site=${encodeURIComponent(facts.siteId)}`;
  const todos: Todo[] = [];
  if (facts.approvedSources === 0)
    todos.push({
      key: "knowledge",
      title: "Bilgi kaynağını onaylayın",
      detail: facts.pendingSources
        ? `${facts.pendingSources} kaynak onayınızı bekliyor. Onaylı bilgi olmadan temsilci yanıt uydurmaz; ziyaretçiyi ekibe yönlendirir.`
        : "Henüz bilgi kaynağı yok. Web sitesi, belge veya metin ekleyin.",
      action: facts.pendingSources ? "Kaynakları incele" : "Bilgi ekle",
      href: `/app/knowledge?${site}`,
    });
  if (!facts.hasConversations)
    todos.push({
      key: "test",
      title: "Temsilcinizi deneyin",
      detail:
        "Henüz bu temsilciyle konuşma yok. Ziyaretçilerden önce birkaç soru sorup yanıtları kontrol edin.",
      action: "Temsilciyi test et",
      href: `/app/agent?${site}`,
    });
  if (!facts.verifiedDomain)
    todos.push({
      key: "domain",
      title: "Alan adınızı doğrulayın",
      detail:
        "Site taraması ve canlı kurulum kodu doğrulanmış alan adı ister. Önizleme kodu 30 gün çalışır.",
      action: "Kurulumu aç",
      href: "/app/onboarding",
    });
  if (facts.status !== "live")
    todos.push({
      key: "publish",
      title: "Temsilciyi yayınlayın",
      detail:
        "Taslak ayarlar yayınlanana kadar canlı widget değişmez. Yayın, kurulum kontrol listesinden geçer.",
      action: "Yayın adımlarına git",
      href: `/app/agent?${site}`,
    });
  if (!facts.installed)
    todos.push({
      key: "install",
      title: "Sitenize ekleyin",
      detail: "Tek satır kodu sitenizin <head> bölümüne yapıştırın.",
      action: "Kurulum kodunu al",
      href: `/app/setup?${site}&step=launch`,
    });
  if (facts.platformName)
    todos.push({
      key: "platform",
      title: `${facts.platformName} bağlantısı planlanıyor`,
      detail:
        "Doğrudan bağlantı hazır olduğunda ürün, stok ve sipariş bilgisi buradan bağlanacak. Şimdilik temsilci onaylı bilgilerden yanıt verir.",
      action: "Entegrasyonları gör",
      href: "/app/business#entegrasyonlar",
    });
  return todos;
}

/** Counts over the last 7 days; each comes from one kind of record. */
export type HubCounts = {
  conversations: number;
  messages: number;
  handedOff: number;
  uncited: number;
  negative: number;
  formsSubmitted: number;
};

export const tagRows: {
  key: keyof Omit<HubCounts, "conversations" | "messages">;
  label: string;
  hint: string;
}[] = [
  {
    key: "formsSubmitted",
    label: "Form tamamlandı",
    hint: "Gönderilen müşteri formları",
  },
  {
    key: "uncited",
    label: "Kaynak gösteremediği yanıtlar",
    hint: "Onaylı bilgiden alıntı içermeyen temsilci yanıtları",
  },
  {
    key: "handedOff",
    label: "Temsilciye devredildi",
    hint: "Ekibinize devredilen konuşmalar",
  },
  {
    key: "negative",
    label: "Olumsuz değerlendirme",
    hint: "Ziyaretçinin beğenmediği yanıtlar",
  },
];
