import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  FirstAgentHero,
  SubscriptionCard,
} from "@/app/app/_components/overview/FirstAgent";
import { setupSteps } from "@/lib/workspace/assistant-setup";

describe("first agent screen", () => {
  it("leads to setup with facts from the product only", () => {
    render(<FirstAgentHero />);
    expect(
      screen.getByRole("heading", { name: "İlk temsilcinizi kuralım" }),
    ).toBeTruthy();
    // jsdom has no showModal; the dialog content is in the DOM regardless.
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    fireEvent.click(
      screen.getByRole("button", { name: /İlk temsilcinizi kurun/ }),
    );
    expect(
      screen.getByRole("link", { name: /Sihirbazla oluştur/ }),
    ).toHaveProperty("pathname", "/app/setup");
    // The wizard is the single setup path; no manual checklist is offered.
    expect(screen.queryByRole("link", { name: /Manuel kurulum/ })).toBeNull();
    expect(screen.getByText(String(setupSteps.length))).toBeTruthy();
    expect(screen.queryByText(/dakika|80\+/)).toBeNull();
  });

  it("shows billing meters, remaining amount and unlimited honestly", () => {
    render(
      <SubscriptionCard
        planBadge="E-ticaret · Manual invoice"
        quota={{
          status: "active",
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
    expect(within(card).queryByRole("note")).toBeNull();
    expect(within(card).getByRole("link", { name: /Yönet/ })).toHaveProperty(
      "pathname",
      "/app/billing",
    );
  });

  it("tells a customer waiting for a plan that the agent is not live yet", () => {
    render(
      <SubscriptionCard
        planBadge="Genel · Manual invoice"
        quota={{
          status: "pending",
          planName: "Manual invoice",
          used: 0,
          limit: null,
          periodEnd: "2027-01-01T00:00:00Z",
          meters: [{ metric: "message", used: 0, limit: null }],
        }}
      />,
    );
    const note = within(
      screen.getByRole("region", { name: "Abonelik" }),
    ).getByRole("note");
    expect(note.textContent).toMatch(/atanmayı bekliyor/);
    expect(screen.queryByText("Limitsiz")).toBeNull();
    expect(note.textContent).toMatch(/canlı yanıt vermez/);
  });

  it("says so when usage cannot be read", () => {
    render(<SubscriptionCard planBadge="Genel · Plan" quota={null} />);
    expect(screen.getByText(/Kullanım bilgisi şu an alınamadı/)).toBeTruthy();
  });
});
