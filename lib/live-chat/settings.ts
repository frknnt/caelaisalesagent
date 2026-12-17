export type LiveChatDay = {
  day: number;
  enabled: boolean;
  start: string;
  end: string;
};

export type LiveChatSettings = {
  enabled: boolean;
  timeZone: string;
  schedule: LiveChatDay[];
  onlineMessage: string;
  offlineMessage: string;
};

export const dayLabels = [
  "Pazar",
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
] as const;

export const defaultLiveChatSchedule: LiveChatDay[] = dayLabels.map(
  (_, day) => ({
    day,
    enabled: day > 0 && day < 6,
    start: "09:00",
    end: "18:00",
  }),
);

export const defaultLiveChatSettings: LiveChatSettings = {
  enabled: true,
  timeZone: "Europe/Istanbul",
  schedule: defaultLiveChatSchedule,
  onlineMessage:
    "Talebiniz ekibimize ulaştı. Müsait bir temsilci bu konuşmadan yanıt verecek.",
  offlineMessage:
    "Şu anda çevrimdışıyız. Mesajınız ekibimize ulaştı; çalışma saatlerinde yanıtlayacağız.",
};

const time = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function normalizeLiveChatSchedule(value: unknown): LiveChatDay[] {
  if (!Array.isArray(value)) return defaultLiveChatSchedule;
  return dayLabels.map((_, day) => {
    const candidate = value.find(
      (item) =>
        item &&
        typeof item === "object" &&
        (item as { day?: unknown }).day === day,
    ) as Partial<LiveChatDay> | undefined;
    return {
      day,
      enabled: candidate?.enabled === true,
      start: time.test(candidate?.start ?? "") ? candidate!.start! : "09:00",
      end: time.test(candidate?.end ?? "") ? candidate!.end! : "18:00",
    };
  });
}

export function validTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format();
    return value.length <= 64;
  } catch {
    return false;
  }
}

export function isLiveChatAvailable(
  settings: LiveChatSettings,
  now = new Date(),
) {
  if (!settings.enabled || !validTimeZone(settings.timeZone)) return false;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: settings.timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    weekday ?? "",
  );
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(
    parts.find((part) => part.type === "minute")?.value ?? 0,
  );
  const current = hour * 60 + minute;
  const rule = settings.schedule.find((item) => item.day === day);
  if (!rule?.enabled) return false;
  const minutes = (value: string) => {
    const match = time.exec(value);
    return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
  };
  const start = minutes(rule.start);
  const end = minutes(rule.end);
  return start === end
    ? true
    : start < end
      ? current >= start && current < end
      : current >= start || current < end;
}
