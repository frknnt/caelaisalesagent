import { expect, test } from "vitest";
import { connectorHealth } from "../../lib/connectors/health";

const crm = {
  kind: "generic_crm",
  enabled: true,
  token_expires_at: null,
  failed: [{ count: 8 }],
  waiting: [{ count: 10 }],
  processing: [{ count: 1 }],
  stale: [{ count: 1 }],
};
test("stale jobs are not counted twice and disabled history stays separate", () => {
  expect(
    connectorHealth(
      [
        crm,
        { ...crm, enabled: false },
        { ...crm, kind: "calendar", enabled: false },
      ],
      0,
    ),
  ).toEqual([
    {
      label: "CRM",
      warning: true,
      detail: "8 başarısız · 1 takılı · 10 bekliyor",
    },
    { label: "Takvim", warning: false, detail: "Kapalı" },
    { label: "Webhook", warning: false, detail: "Kurulmadı" },
  ]);
});
test("an expired token warns even with an empty queue", () => {
  const empty = { ...crm, failed: [], waiting: [], processing: [], stale: [] };
  expect(connectorHealth([empty], 0)[0]?.detail).toBe("Etkin · Kuyruk boş");
  expect(
    connectorHealth(
      [{ ...empty, token_expires_at: new Date(0).toISOString() }],
      1,
    )[0]?.detail,
  ).toBe("Yetki süresi doldu");
  expect(
    connectorHealth([{ ...empty, processing: [{ count: 1 }] }], 0)[0]?.detail,
  ).toBe("1 işleniyor");
});
