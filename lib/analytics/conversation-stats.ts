export const conversationStatKeys = [
  "conversations",
  "messages",
  "positive",
  "negative",
  "leads",
  "handoffs",
  "connectorCalls",
] as const;

export type ConversationStatKey = (typeof conversationStatKeys)[number];

/** Null when that one count could not be read; it is never filled in. */
export type ConversationStats = Record<ConversationStatKey, number | null>;

export const conversationStatLabels: Record<
  ConversationStatKey,
  { label: string; hint: string }
> = {
  conversations: {
    label: "Sohbet",
    hint: "Dönemde başlayan benzersiz sohbetler",
  },
  messages: { label: "Mesaj", hint: "Ziyaretçi ve asistan mesajları" },
  positive: { label: "Olumlu değerlendirme", hint: "Beğenilen yanıtlar" },
  negative: { label: "Olumsuz değerlendirme", hint: "Beğenilmeyen yanıtlar" },
  leads: {
    label: "Potansiyel müşteri",
    hint: "Nitelendirme kayıtları; bir sohbet birden çok kez puanlanabilir",
  },
  handoffs: {
    label: "İnsan desteği istendi",
    hint: "Ekibe devredilen sohbetler",
  },
  connectorCalls: {
    label: "Bağlayıcı çağrısı",
    hint: "CRM, takvim ve webhook denemeleri",
  },
};

/** Turns per-query results into stats; a failed query stays null. */
export function toConversationStats(
  results: Record<
    ConversationStatKey,
    { count: number | null; error: unknown }
  >,
): ConversationStats {
  return Object.fromEntries(
    conversationStatKeys.map((key) => [
      key,
      results[key].error ? null : (results[key].count ?? 0),
    ]),
  ) as ConversationStats;
}
