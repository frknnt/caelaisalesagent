import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  FirstAgentHero,
  SubscriptionCard,
} from "@/app/app/_components/overview/FirstAgent";
import { onboardingSteps } from "@/lib/onboarding/steps";

describe("first agent screen", () => {
  it("leads to setup with facts from the product only", () => {
    render(<FirstAgentHero />);
    expect(
      screen.getByRole("heading", { name: "İlk temsilcinizi kuralım" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /İlk temsilcinizi kurun/ }),
    ).toHaveProperty("pathname", "/app/onboarding");
    expect(screen.getByText(String(onboardingSteps.length))).toBeTruthy();
    expect(screen.queryByText(/dakika|80\+/)).toBeNull();
  });

  it("shows billing meters, remaining amount and unlimited honestly", () => {
    render(
      <SubscriptionCard
        planBadge="E-ticaret · Manual invoice"
        quota={{
          planName: "Manual invoice",
          used: 40,
          limit: 100,
          periodEnd: "2027-01-01T00:00:00Z",
          meters: [
            { metric: "agent", used: 0, limit: 1 },
            { metric: "site", used: 1, limit: null },
            { metric: "message", used: 40, limit: 100 },
          ],
        }}
      />,
    );
    const card = screen.getByRole("region", { name: "Abonelik" });
    expect(within(card).getByText("E-ticaret · Manual invoice")).toBeTruthy();
    expect(within(card).getByText("1 kaldı")).toBeTruthy();
    expect(within(card).getByText("60 kaldı")).toBeTruthy();
    expect(within(card).getByText("Limitsiz")).toBeTruthy();
    expect(within(card).getByRole("link", { name: /Yönet/ })).toHaveProperty(
      "pathname",
      "/app/billing",
    );
  });

  it("says so when usage cannot be read", () => {
    render(<SubscriptionCard planBadge="Genel · Plan" quota={null} />);
    expect(screen.getByText(/Kullanım bilgisi şu an alınamadı/)).toBeTruthy();
  });
});
