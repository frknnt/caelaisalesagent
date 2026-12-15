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
  usage: [],
  alerts: [],
};

describe("BillingDashboard", () => {
  it("renders the pricing-themed plan catalog with current plan badge and renewal date", () => {
    render(<BillingDashboard overview={overview} line="ecommerce" />);
    expect(
      screen.getByRole("heading", { name: "Planınızı seçin" }),
    ).toBeTruthy();
    expect(screen.getByText("E-ticaret · Manuel fatura")).toBeTruthy();
    expect(screen.getByText("Aktif")).toBeTruthy();
    expect(screen.getByText(/1 Ocak 2027/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Ek paketler" })).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Faturalandırma kontrolleri" }),
    ).toBeNull();
  });
});
