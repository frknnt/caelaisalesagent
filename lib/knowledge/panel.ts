/** Tabs of the Bilgi page, in ChatLab's Training order. */
export const knowledgeTabs = [
  { key: "links", label: "Bağlantılar", types: ["site", "url"] },
  { key: "files", label: "Dosyalar", types: ["file"] },
  { key: "qa", label: "Soru-cevap", types: ["faq"] },
  { key: "text", label: "Metin", types: ["manual"] },
  { key: "corrections", label: "Düzeltmeler", types: [] },
  { key: "catalog", label: "E-ticaret kataloğu", types: [] },
  { key: "optimizer", label: "Optimize edici", types: [] },
] as const;

export type KnowledgeTab = (typeof knowledgeTabs)[number]["key"];

export function trainingTime(
  created: string,
  finished: string | null,
  now: number,
) {
  const ms = (finished ? Date.parse(finished) : now) - Date.parse(created);
  if (!Number.isFinite(ms)) return null;
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 1) return "1 sn’den az";
  if (seconds < 60) return seconds + " sn";
  const minutes = Math.floor(seconds / 60);
  return minutes < 60
    ? minutes + " dk " + (seconds % 60) + " sn"
    : Math.floor(minutes / 60) + " sa " + (minutes % 60) + " dk";
}

export function trainingFailure(code: string) {
  switch (code) {
    case "EMBEDDING_PROVIDER_UNAVAILABLE":
      return "sağlayıcı yapılandırılmadı";
    case "EMBEDDING_PROVIDER_AUTH":
      return "sağlayıcı erişimi reddetti";
    case "EMBEDDING_INVALID_RESPONSE":
      return "sağlayıcı geçersiz vektör döndürdü";
    case "EMBEDDING_PROVIDER_ERROR":
      return "sağlayıcıya ulaşılamadı";
    default:
      return null;
  }
}

export const pageSizes = [10, 25, 50, 100] as const;
export type PageSize = (typeof pageSizes)[number];

export function parseKnowledgeView(params: Record<string, unknown>): {
  tab: KnowledgeTab;
  per: PageSize;
  page: number;
} {
  const tab =
    knowledgeTabs.find((item) => item.key === params.tab)?.key ?? "links";
  const per =
    pageSizes.find((size) => String(size) === params.per) ?? pageSizes[0];
  const page = Number(params.page);
  return {
    tab,
    per,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function tabOfSourceType(sourceType: string): KnowledgeTab {
  return (
    knowledgeTabs.find((item) =>
      (item.types as readonly string[]).includes(sourceType),
    )?.key ?? "links"
  );
}

/** One page of a list; a page past the end shows the last page. */
export function paginate<T>(items: T[], per: number, page: number) {
  const pages = Math.max(1, Math.ceil(items.length / per));
  const current = Math.min(page, pages);
  return {
    items: items.slice((current - 1) * per, current * per),
    page: current,
    pages,
  };
}

export const QA_QUESTION_MAX = 300;
export const QA_ANSWER_MAX = 4000;

/**
 * A question-answer pair as the text of an FAQ source. The question doubles
 * as the source name, cut to the name limit.
 */
export function qaSource(
  question: string,
  answer: string,
): { name: string; text: string } | { error: string } {
  const q = question.replace(/\s+/g, " ").trim();
  const a = answer.trim();
  if (q.length < 2 || q.length > QA_QUESTION_MAX)
    return { error: "INVALID_QA_QUESTION" };
  if (!a || a.length > QA_ANSWER_MAX) return { error: "INVALID_QA_ANSWER" };
  return {
    name: q.length > 160 ? `${q.slice(0, 159)}…` : q,
    text: `Soru: ${q}\nCevap: ${a}`,
  };
}
