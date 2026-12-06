import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RevenueDashboard } from "@/app/app/revenue/_components/RevenueDashboard";

vi.mock("@/app/app/revenue/actions", () => ({ submitManualOutcome: vi.fn() }));

describe("RevenueDashboard", () => {
  it("makes missing sync and multi-currency revenue explicit", () => {
    render(
      <RevenueDashboard
        month="2026-12"
        timezone="Europe/Istanbul"
        report={{
          opportunityCount: 2,
          qualifiedLeadCount: 2,
          qualifiedWithCrmCount: 1,
          wonCount: 1,
          lostCount: 0,
          noShowCount: 1,
          winRate: 1,
          noShowRate: 0.5,
          averageSalesCycleMs: 86_400_000,
          revenueByCurrency: [
            ["TRY", 125000],
            ["USD", 5000],
          ],
          missingSiteCount: 1,
          unhealthySources: [],
          hasRevenueData: true,
          attributions: [
            {
              opportunityId: "a0000000-0000-4000-8000-000000000001",
              leadId: "l",
              sessionId: "s",
              schemaVersionId: "v",
              variantKey: "baseline",
              outcome: "won",
              revenueMinor: 125000,
              currency: "TRY",
            },
          ],
        }}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "CRM data missing",
    );
    expect(screen.getByText(/₺1,250.00|TRY\s*1,250.00/)).toBeTruthy();
    expect(screen.getByText(/\$50.00|USD\s*50.00/)).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Record a verified sales outcome" }),
    ).toBeTruthy();
  });

  it("does not label absent revenue as zero", () => {
    render(
      <RevenueDashboard
        month="2026-12"
        timezone="UTC"
        report={{
          opportunityCount: 0,
          qualifiedLeadCount: 0,
          qualifiedWithCrmCount: 0,
          wonCount: 0,
          lostCount: 0,
          noShowCount: 0,
          winRate: null,
          noShowRate: null,
          averageSalesCycleMs: null,
          revenueByCurrency: [],
          missingSiteCount: 1,
          unhealthySources: [],
          hasRevenueData: false,
          attributions: [],
        }}
      />,
    );
    expect(screen.getByText("Revenue has not been synced yet.")).toBeTruthy();
    expect(screen.getAllByText("No data")).toHaveLength(3);
  });
});
