import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/app/app/plans/actions", () => ({
  purchaseAddonAction: vi.fn(async () => null),
}));

import { AddonStore } from "@/app/app/plans/_components/AddonStore";
import { PlansView } from "@/app/app/plans/_components/PlansView";
import type { PlanCatalogData } from "@/lib/billing/catalog";
import { lineDefinitions } from "@/lib/workspace/assistant-line";

const catalog: PlanCatalogData = {
  plans: [
    {
      id: "start",
      name: "Başlangıç",
      audience: "Tek site",
      description: "İlk asistan",
      features: ["Web sohbeti"],
      trialDays: null,
      recommended: false,
      monthlyKurus: 0,
      annualKurus: null,
      limits: { agent: { soft_limit: null, hard_limit: 1, grace_amount: 0 } },
    },
    {
      id: "team",
      name: "Team",
      audience: "Satış ekibi",
      description: "Ortak gelen kutusu",
      features: ["CRM bağlantıları"],
      trialDays: 14,
      recommended: true,
      monthlyKurus: 150000,
      annualKurus: 1500000,
      limits: { seat: { soft_limit: 4, hard_limit: 5, grace_amount: 0 } },
    },
    {
      id: "scale",
      name: "Scale",
      audience: "Çok siteli",
      description: "",
      features: [],
      trialDays: null,
      recommended: false,
      monthlyKurus: 450000,
      annualKurus: null,
      limits: {},
    },
  ],
  addons: [
    {
      key: "seat",
      title: "Ek kullanıcı",
      detail: "Bir kişi daha",
      metric: "seat",
      quantity: 1,
      priceKurus: 50000,
    },
  ],
};

const summary = {
  planId: "team",
  planName: "Team",
  periodStart: "2026-12-01T00:00:00Z",
  periodEnd: "2027-01-01T00:00:00Z",
  monthlyKurus: 150000,
  annualKurus: 1500000,
  canBuyAddons: true,
  addons: [],
};

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

describe("plans from the database catalog", () => {
  it("shows VAT-excluded prices, the free plan and the customer's plan", async () => {
    const user = userEvent.setup();
    render(
      <PlansView
        line={lineDefinitions.universal}
        catalog={catalog}
        summary={summary}
        now="2026-12-10T00:00:00Z"
      />,
    );
    expect(screen.queryByText("Özel teklif")).toBeNull();
    const start = screen.getByRole("listitem", { name: "Başlangıç" });
    expect(within(start).getByText("Ücretsiz")).toBeTruthy();
    expect(
      within(start).getByRole("link", { name: /Ücretsiz devam et/ }),
    ).toHaveProperty("pathname", "/app");

    const team = screen.getByRole("listitem", { name: "Team" });
    expect(within(team).getByText(/1\.500/)).toBeTruthy();
    expect(within(team).getByText("+ KDV / ay")).toBeTruthy();
    expect(within(team).getByText("Mevcut planınız")).toBeTruthy();
    expect(within(team).getByText("Şu an bu plandasınız")).toBeTruthy();
    expect(within(team).queryByRole("link")).toBeNull();
    expect(within(team).getByText("5")).toBeTruthy();

    const scale = screen.getByRole("listitem", { name: "Scale" });
    expect(
      within(scale).getByRole("link", { name: /Satış ekibiyle görüşün/ }),
    ).toHaveProperty("pathname", "/contact");

    const period = screen.getByRole("radiogroup", {
      name: "Faturalama dönemi",
    });
    await user.click(within(period).getByRole("radio", { name: "Yıllık" }));
    expect(within(team).getByText(/15\.000/)).toBeTruthy();
    expect(within(team).getByText("+ KDV / yıl")).toBeTruthy();
    // A plan without a yearly price keeps its monthly price.
    expect(within(scale).getByText("+ KDV / ay")).toBeTruthy();
    expect(
      within(scale).getByText("Bu planda yalnız aylık ödeme var"),
    ).toBeTruthy();
  });

  it("falls back to the written wording without published plans", () => {
    render(
      <PlansView
        line={lineDefinitions.universal}
        catalog={{ plans: [], addons: [] }}
      />,
    );
    expect(screen.getAllByText("Özel teklif")).toHaveLength(2);
  });
});

describe("AddonStore", () => {
  it("lets an owner confirm the shown price for this period", async () => {
    const user = userEvent.setup();
    render(
      <AddonStore
        addons={catalog.addons}
        owned={[]}
        canBuy
        periodEnd="2027-01-01T00:00:00Z"
        now="2026-12-10T00:00:00Z"
      />,
    );
    await user.click(screen.getByRole("button", { name: "Ek kullanıcı ekle" }));
    const dialog = screen.getByRole("dialog", {
      name: "Ek kullanıcı eklensin mi?",
    });
    expect(within(dialog).getAllByText(/500.*\+ KDV/).length).toBeGreaterThan(
      0,
    );
    expect(
      within(dialog).getByText(/Bu dönem, 1 Ocak 2027 tarihine kadar/),
    ).toBeTruthy();
    const confirm = within(dialog).getByRole("checkbox");
    expect(confirm).toHaveProperty("required", true);
    expect(
      (
        dialog.querySelector(
          'input[name="confirmedPriceKurus"]',
        ) as HTMLInputElement
      ).value,
    ).toBe("50000");
    await user.click(within(dialog).getByRole("button", { name: "Kapat" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is read-only for members who cannot buy", () => {
    render(
      <AddonStore
        addons={catalog.addons}
        owned={[]}
        canBuy={false}
        periodEnd="2027-01-01T00:00:00Z"
        now="2026-12-10T00:00:00Z"
      />,
    );
    expect(screen.queryByRole("button", { name: /ekle/ })).toBeNull();
    expect(screen.getByText(/hesap sahibi veya yöneticiler/)).toBeTruthy();
  });

  it("lists this period's purchases and warns before stock add-ons end", () => {
    render(
      <AddonStore
        addons={catalog.addons}
        owned={[
          {
            id: "1",
            title: "Ek kullanıcı",
            metric: "seat",
            quantity: 1,
            priceKurus: 50000,
            status: "active",
            periodEnd: "2027-01-01T00:00:00Z",
          },
          {
            id: "2",
            title: "Ek kullanıcı",
            metric: "seat",
            quantity: 1,
            priceKurus: 50000,
            status: "pending",
            periodEnd: "2027-01-01T00:00:00Z",
          },
        ]}
        canBuy
        periodEnd="2027-01-01T00:00:00Z"
        now="2026-12-29T00:00:00Z"
      />,
    );
    expect(screen.getByText("Açık")).toBeTruthy();
    expect(screen.getByText("Cael onayı bekliyor")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(
      /3 gün içinde bitiyor/,
    );
  });
});
