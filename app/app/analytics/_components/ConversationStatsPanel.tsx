import {
  conversationStatKeys,
  conversationStatLabels,
  type ConversationStats,
} from "@/lib/analytics/conversation-stats";

const number = new Intl.NumberFormat("tr-TR");

/** ChatLab's "Conversation statistics" for the chosen month. */
export function ConversationStatsPanel({
  stats,
}: {
  stats: ConversationStats;
}) {
  return (
    <section
      aria-labelledby="conversation-stats-title"
      className="border-line bg-paper rounded-card border p-6"
    >
      <h2 id="conversation-stats-title" className="text-xl font-medium">
        Sohbet istatistikleri
      </h2>
      <p className="text-body mt-1 text-sm">
        Seçili ayda, tüm siteler. Sayılar kayıtlardan doğrudan sayılır.
      </p>
      <dl className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {conversationStatKeys.map((key) => {
          const value = stats[key];
          return (
            <div key={key} className="bg-mist rounded-2xl p-4">
              <dt className="text-sm font-semibold">
                {conversationStatLabels[key].label}
              </dt>
              <dd>
                <span className="font-display mt-1 block text-[1.75rem] font-semibold tabular-nums">
                  {value === null ? "—" : number.format(value)}
                </span>
                <span className="text-body block text-xs">
                  {value === null
                    ? "Bu sayıyı görme yetkiniz yok veya şu an alınamadı."
                    : conversationStatLabels[key].hint}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
