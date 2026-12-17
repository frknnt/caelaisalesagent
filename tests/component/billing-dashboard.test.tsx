import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BillingDashboard } from "@/app/app/billing/_components/BillingDashboard";
import type { BillingOverview } from "@/lib/billing/types";

const overview: BillingOverview = {
  planId: "team",
  planName: "Team",
  status: "active",
  billingMode: "manual_invoice",
  periodStart: "2026-12-01T00:00:00.000Z",
  periodEnd: "2027-01-01T00:00:00.000Z",
  ledgerEntries: 4,
  usage: [
    { metric: "agent", used: 2, softLimit: null, hardLimit: 3, graceAmount: 0 },
    {
      metric: "message",
      used: 950,
      softLimit: 800,
      hardLimit: 1000,
      graceAmount: 0,
    },
    {
      metric: "seat",
      used: 4,
      softLimit: null,
      hardLimit: null,
      graceAmount: 0,
    },
  ],
  alerts: [
    {
      id: 1,
      metric: "message",
      kind: "soft_limit",
      used: 950,
      threshold: 800,
      createdAt: "2026-12-12T00:00:00.000Z",
    },
  ],
};

describe("BillingDashboard", () => {
  it("shows the plan, the period and usage against the plan", () => {
    render(
      <BillingDashboard
        overview={overview}
        line="ecommerce"
        monthlyKurus={123400}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Abonelik" }),
    ).toBeTruthy();
    expect(screen.getByText("E-ticaret · Team")).toBeTruthy();
    expect(screen.getByText(/Manuel fatura.*1\.234.*KDV/)).toBeTruthy();
    expect(screen.getByText("Aktif")).toBeTruthy();
    expect(screen.getByText(/31 Aralık 2026/)).toBeTruthy();
    expect(screen.getByText(/1 Ocak 2027 tarihinde yenilenir/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Planları gör" }).getAttribute("href"),
    ).toBe("/app/plans");
    const messages = screen.getByRole("meter", { name: "Mesaj (bu dönem)" });
    expect(messages.getAttribute("aria-valuenow")).toBe("950");
    expect(messages.getAttribute("aria-valuemax")).toBe("1000");
    expect(screen.getByText(/sınırsız/)).toBeTruthy();
    expect(screen.getByText(/uyarı eşiği geçildi/)).toBeTruthy();
    // Choosing a plan is on /app/plans, not here.
    expect(
      screen.queryByRole("heading", { name: "Planınızı seçin" }),
    ).toBeNull();
  });

  it("explains the pending state and shows the open request", () => {
    render(
      <BillingDashboard
        overview={{ ...overview, status: "pending", planName: "Plan bekliyor" }}
        request={{
          id: "r1",
          planId: "team",
          planName: "Team",
          createdAt: "2026-12-10T09:00:00Z",
        }}
      />,
    );
    expect(screen.getByRole("note").textContent).toMatch(
      /Cael ekibi tarafından atanmayı bekliyor/,
    );
    expect(screen.getByRole("status").textContent).toMatch(
      /Team planı için talebiniz 10 Aralık tarihinde gönderildi/,
    );
    expect(
      screen.getByRole("link", { name: "Plan talep et" }).getAttribute("href"),
    ).toBe("/app/plans");
    expect(screen.queryByText(/sınırsız/i)).toBeNull();
    expect(screen.queryByText(/Bu dönem/)).toBeNull();
  });
});
