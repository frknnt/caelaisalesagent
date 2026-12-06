/** The last 30 full UTC days, shared by the page and the server action. */
export function analysisWindow(now: Date) {
  const to = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  const from = new Date(to.getTime() - 30 * 86_400_000);
  const day = (date: Date) => date.toISOString().slice(0, 10);
  return {
    from,
    to,
    label: `${day(from)}..${day(new Date(to.getTime() - 86_400_000))}`,
  };
}
