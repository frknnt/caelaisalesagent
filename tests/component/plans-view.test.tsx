import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { PlansView } from "@/app/app/plans/_components/PlansView";
import { lineDefinitions } from "@/lib/workspace/assistant-line";
import { planOffers } from "@/lib/workspace/plan-catalog";

const original = planOffers.hospitality.map((offer) => ({ ...offer }));

describe("PlansView", () => {
  afterEach(() => {
    planOffers.hospitality = original.map((offer) => ({ ...offer }));
  });

  it("shows the price-free skeleton without a period switch", () => {
    render(<PlansView line={lineDefinitions.ecommerce} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Planınızı seçin" }),
    ).toBeTruthy();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.getByText("Ücretsiz")).toBeTruthy();
    expect(screen.getAllByText("Özel teklif")).toHaveLength(2);
    expect(screen.getAllByText("Yakında")).toHaveLength(5);
    expect(screen.getAllByText("Planlanan")).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: /Ücretsiz devam et/ }),
    ).toHaveProperty("pathname", "/app");
    expect(screen.getByText("Önerilen")).toBeTruthy();
    expect(screen.queryByText(/\d+\s*(₺|\$|€)|(₺|\$|€)\s*\d/)).toBeNull();
  });

  it("switches monthly and annual amounts once they are set", async () => {
    const user = userEvent.setup();
    planOffers.hospitality = planOffers.hospitality.map((offer) =>
      offer.planId === "team"
        ? {
            ...offer,
            monthly: { amount: 1000, currency: "TRY" },
            annual: { amount: 10000, currency: "TRY" },
            trialDays: 7,
          }
        : offer,
    );
    render(<PlansView line={lineDefinitions.hospitality} />);
    const period = screen.getByRole("radiogroup", {
      name: "Faturalama dönemi",
    });
    const team = screen.getByRole("listitem", { name: "Team" });
    expect(within(team).getByText(/1\.000/)).toBeTruthy();
    expect(within(team).getByText("/ ay")).toBeTruthy();
    expect(within(team).getByText("7 gün ücretsiz deneme")).toBeTruthy();

    await user.click(within(period).getByRole("radio", { name: "Yıllık" }));
    expect(
      within(period).getByRole("radio", { name: "Yıllık" }),
    ).toHaveProperty("ariaChecked", "true");
    expect(within(team).getByText(/10\.000/)).toBeTruthy();
    expect(within(team).getByText("/ yıl")).toBeTruthy();
  });
});
