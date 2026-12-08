import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AnalyticsDashboard } from "@/app/app/analytics/_components/AnalyticsDashboard";

describe("P3.2 analytics dashboard", () => {
  it("renders raw-consistent monthly metrics, funnel and journey", () => {
    render(
      <AnalyticsDashboard
        month="2026-12"
        timezone="Europe/Istanbul"
        report={{
          rawEventCount: 3,
          sessionCount: 1,
          leadCount: 1,
          qualifiedRate: 1,
          speedToLeadMs: 42000,
          funnel: [
            { type: "view", count: 1 },
            { type: "lead", count: 1 },
          ],
          questionDropOff: [
            { fieldKey: "budget", viewed: 1, completed: 0, dropOffRate: 1 },
          ],
          journeys: [
            {
              sessionId: "a0000000-0000-4000-8000-000000000901",
              events: [
                {
                  id: "a0000000-0000-4000-8000-000000000801",
                  type: "view",
                  sessionId: "a0000000-0000-4000-8000-000000000901",
                  surface: "page",
                  campaign: "winter-demo",
                  occurredAt: "2026-12-04T10:00:00.000Z",
                  organizationId: "a0000000-0000-4000-8000-000000000001",
                  siteId: "a0000000-0000-4000-8000-000000000101",
                },
              ],
            },
          ],
        }}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Müşteri yolculuğu raporu" }),
    ).toBeTruthy();
    expect(screen.getByText("42 sn")).toBeTruthy();
    expect(screen.getAllByText("%100")).toHaveLength(2);
    expect(screen.getByText("Görüntüleme · Sayfa · winter-demo")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "CSV olarak dışa aktar" })
        .getAttribute("href"),
    ).toContain("Europe%2FIstanbul");
  });

  it("renders empty report state", () => {
    render(
      <AnalyticsDashboard
        month="2026-12"
        timezone="UTC"
        report={{
          rawEventCount: 0,
          sessionCount: 0,
          leadCount: 0,
          qualifiedRate: 0,
          speedToLeadMs: null,
          funnel: [],
          questionDropOff: [],
          journeys: [],
        }}
      />,
    );
    expect(screen.getByText("Bu tarih aralığında olay yok.")).toBeTruthy();
    expect(
      screen.getByText(
        "Bu ay ve saat dilimiyle eşleşen müşteri yolculuğu yok.",
      ),
    ).toBeTruthy();
  });
});
