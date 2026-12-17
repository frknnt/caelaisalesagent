import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BillingDashboard } from "@/app/app/billing/_components/BillingDashboard";
import type { BillingOverview, BillingUsage } from "@/lib/billing/types";

function overview(
  credits: BillingUsage,
  status: BillingOverview["status"] = "active",
): BillingOverview {
  return {
    planId: "growth",
    planName: "Büyüme",
    status,
    billingMode: "manual_invoice",
    periodStart: "2026-12-01T00:00:00.000Z",
    periodEnd: "2027-01-01T00:00:00.000Z",
    ledgerEntries: 3,
    usage: [
      credits,
      {
        metric: "agent",
        used: 1,
        softLimit: null,
        hardLimit: 3,
        graceAmount: 0,
      },
    ],
    alerts: [],
  };
}

describe("BillingDashboard credits row (F08)", () => {
  it("shows used and remaining credits as one usage row", () => {
    render(
      <BillingDashboard
        overview={overview({
          metric: "credits",
          used: 1_250,
          softLimit: 6_400,
          hardLimit: 8_000,
          graceAmount: 0,
        })}
      />,
    );
    expect(screen.getByText("Kredi (bu dönem)")).toBeTruthy();
    expect(screen.getByText("Kalan 6.750 kredi")).toBeTruthy();
    const meter = screen.getByRole("meter", { name: "Kredi (bu dönem)" });
    expect(meter.getAttribute("aria-valuemax")).toBe("8000");
    expect(meter.getAttribute("aria-valuenow")).toBe("1250");
  });

  it("never shows a negative remainder", () => {
    render(
      <BillingDashboard
        overview={overview({
          metric: "credits",
          used: 1_500,
          softLimit: null,
          hardLimit: 1_500,
          graceAmount: 0,
        })}
      />,
    );
    expect(screen.getByText("Kalan 0 kredi")).toBeTruthy();
  });

  it("shows no remainder for unlimited credits or a pending plan", () => {
    const { unmount } = render(
      <BillingDashboard
        overview={overview({
          metric: "credits",
          used: 12,
          softLimit: null,
          hardLimit: null,
          graceAmount: 0,
        })}
      />,
    );
    expect(screen.queryByText(/^Kalan/)).toBeNull();
    unmount();
    render(
      <BillingDashboard
        overview={overview(
          {
            metric: "credits",
            used: 0,
            softLimit: null,
            hardLimit: 300,
            graceAmount: 0,
          },
          "pending",
        )}
      />,
    );
    expect(screen.queryByText(/^Kalan/)).toBeNull();
  });
});
