export const connectorLabels = {
  generic_crm: "CRM",
  calendar: "Takvim",
  webhook: "Webhook",
};

type Counts = { count: number }[];
type Config = {
  kind: string;
  enabled: boolean;
  token_expires_at: string | null;
  failed: Counts;
  waiting: Counts;
  processing: Counts;
  stale: Counts;
};

export function connectorHealth(configs: Config[], now: number) {
  return Object.entries(connectorLabels).map(([kind, label]) => {
    const all = configs.filter((c) => c.kind === kind);
    const active = all.filter((c) => c.enabled);
    const count = (key: "failed" | "waiting" | "processing" | "stale") =>
      active.reduce((sum, c) => sum + (c[key][0]?.count ?? 0), 0);
    const failed = count("failed"),
      waiting = count("waiting"),
      stale = count("stale"),
      processing = count("processing") - stale;
    const expired = active.some(
      (c) => c.token_expires_at && Date.parse(c.token_expires_at) <= now,
    );
    const detail = [
      expired && "Yetki süresi doldu",
      failed && `${failed} başarısız`,
      stale && `${stale} takılı`,
      waiting && `${waiting} bekliyor`,
      processing && `${processing} işleniyor`,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      label,
      warning: Boolean(expired || failed || stale),
      detail:
        detail ||
        (!all.length
          ? "Kurulmadı"
          : !active.length
            ? "Kapalı"
            : "Etkin · Kuyruk boş"),
    };
  });
}
