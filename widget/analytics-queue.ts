import type { AnalyticsEventInput } from "../lib/analytics/types";

type QueueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export class AnalyticsQueue {
  constructor(
    private readonly storage: QueueStorage,
    private readonly key = "cael.analytics.v1",
  ) {}
  read(): AnalyticsEventInput[] {
    try {
      const value = JSON.parse(this.storage.getItem(this.key) ?? "[]");
      return Array.isArray(value) ? value.slice(-100) : [];
    } catch {
      return [];
    }
  }
  enqueue(event: AnalyticsEventInput) {
    const events = this.read();
    if (!events.some((item) => item.id === event.id)) events.push(event);
    this.storage.setItem(this.key, JSON.stringify(events.slice(-100)));
  }
  async flush(send: (events: AnalyticsEventInput[]) => Promise<boolean>) {
    const events = this.read();
    if (!events.length) return true;
    let accepted = false;
    try {
      accepted = await send(events);
    } catch {
      accepted = false;
    }
    if (accepted) this.storage.removeItem(this.key);
    return accepted;
  }
}
