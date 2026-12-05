export type AnalyticsDateRange = {
  from: Date;
  to: Date;
  timezone: string;
  month: string;
};

export function parseAnalyticsDateRange(
  params: { month?: string | undefined; timezone?: string | undefined },
  now = new Date(),
): AnalyticsDateRange {
  const timezone = params.timezone ?? "Europe/Istanbul";
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone }).format(now);
  } catch {
    throw new Error("INVALID_TIMEZONE");
  }
  const fallbackMonth = now.toISOString().slice(0, 7);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "")
    ? params.month!
    : fallbackMonth;
  const [yearText, valueText] = month.split("-");
  const year = Number(yearText);
  const value = Number(valueText);
  const offsetAt = (instant: Date) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(instant);
    const get = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value);
    return (
      Date.UTC(
        get("year"),
        get("month") - 1,
        get("day"),
        get("hour"),
        get("minute"),
        get("second"),
      ) - instant.getTime()
    );
  };
  const localMidnightUtc = (y: number, m: number) => {
    const guess = new Date(Date.UTC(y, m, 1));
    const first = new Date(guess.getTime() - offsetAt(guess));
    return new Date(guess.getTime() - offsetAt(first));
  };
  return {
    from: localMidnightUtc(year, value - 1),
    to: localMidnightUtc(
      value === 12 ? year + 1 : year,
      value === 12 ? 0 : value,
    ),
    timezone,
    month,
  };
}
