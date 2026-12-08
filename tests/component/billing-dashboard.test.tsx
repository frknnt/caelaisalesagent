import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BillingDashboard } from "@/app/app/billing/_components/BillingDashboard";
import type { BillingOverview } from "@/lib/billing/types";

const overview: BillingOverview = {
  planName: "Manual invoice",
  status: "active",
  billingMode: "manual_invoice",
  periodStart: "2026-12-01T00:00:00.000Z",
  periodEnd: "2027-01-01T00:00:00.000Z",
  ledgerEntries: 4,
  usage: [
    { metric: "agent", used: 1, softLimit: 2, hardLimit: 3, graceAmount: 1 },
    {
      metric: "site",
      used: 1,
      softLimit: null,
      hardLimit: null,
      graceAmount: 0,
    },
    {
      metric: "message",
      used: 2,
      softLimit: null,
      hardLimit: null,
      graceAmount: 0,
    },
    {
      metric: "ingestion",
      used: 0,
      softLimit: null,
      hardLimit: null,
      graceAmount: 0,
    },
    {
      metric: "storage",
      used: 1_048_576,
      softLimit: null,
      hardLimit: null,
      graceAmount: 0,
    },
    {
      metric: "seat",
      used: 1,
      softLimit: null,
      hardLimit: null,
      graceAmount: 0,
    },
    {
      metric: "connector",
      used: 0,
      softLimit: null,
      hardLimit: null,
      graceAmount: 0,
    },
  ],
  alerts: [],
};

describe("BillingDashboard", () => {
  it("renders manual invoice usage and the empty alert state", () => {
    render(<BillingDashboard overview={overview} />);
    expect(
      screen.getByRole("heading", { name: "Faturalandırma kontrolleri" }),
    ).toBeTruthy();
    expect(screen.getByText("Manuel fatura", { selector: "dd" })).toBeTruthy();
    expect(screen.getByText("Açık kullanım uyarısı yok.")).toBeTruthy();
    expect(screen.getByText("1 MB", { exact: false })).toBeTruthy();
  });

  it("renders a soft usage alert without billing payload data", () => {
    render(
      <BillingDashboard
        overview={{
          ...overview,
          alerts: [
            {
              id: 1,
              metric: "message",
              kind: "soft_limit",
              used: 8,
              threshold: 8,
              createdAt: "2026-12-04T00:00:00Z",
            },
          ],
        }}
      />,
    );
    expect(
      screen.getByText(/Mesajlar, 8 sınırının 8 değerine ulaştı/),
    ).toBeTruthy();
  });
});
