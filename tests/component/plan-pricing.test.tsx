import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/app/app/plans/actions", () => ({
  purchaseAddonAction: vi.fn(async () => null),
  requestPlanAction: vi.fn(async () => null),
  withdrawPlanRequestAction: vi.fn(async () => null),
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
      recommended: true,
      monthlyKurus: 150000,
      annualKurus: 1500000,
      limits: {
        credits: { soft_limit: null, hard_limit: 2400, grace_amount: 0 },
        seat: { soft_limit: 4, hard_limit: 5, grace_amount: 0 },
      },
    },
    {
      id: "scale",
      name: "Scale",
      audience: "Çok siteli",
      description: "",
      features: [],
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
  it("shows VAT-excluded prices, a quoted plan and the customer's plan", async () => {
    const user = userEvent.setup();
    render(
      <PlansView
        line={lineDefinitions.universal}
        catalog={catalog}
        currentPlanId="team"
        planName="Team"
        canRequest
      />,
    );
    expect(screen.queryByText(/Ücretsiz/)).toBeNull();
    expect(screen.getByText(/Şu an Team kullanıyorsunuz/)).toBeTruthy();
    const start = screen.getByRole("listitem", { name: "Başlangıç" });
    expect(within(start).getByText("Özel teklif")).toBeTruthy();
    expect(
      within(start).getByRole("button", { name: "Bu planı talep et" }),
    ).toBeTruthy();

    const team = screen.getByRole("listitem", { name: "Team" });
    expect(within(team).getByText(/1\.500/)).toBeTruthy();
    expect(within(team).getByText("+ KDV / ay")).toBeTruthy();
    expect(within(team).getByText("Mevcut planınız")).toBeTruthy();
    expect(within(team).getByText("Şu an bu plandasınız")).toBeTruthy();
    expect(within(team).queryByRole("button")).toBeNull();
    expect(within(team).getByText("5")).toBeTruthy();
    expect(within(team).getByText("Yanıt kredisi / ay")).toBeTruthy();
    expect(within(team).getByText("2.400")).toBeTruthy();

    const scale = screen.getByRole("listitem", { name: "Scale" });
    const ask = within(scale).getByRole("button", {
      name: "Bu planı talep et",
    });
    expect(ask.getAttribute("aria-describedby")).toBe("plan-scale");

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
    // Add-ons are bought on the subscription page.
    expect(
      screen.getByRole("link", { name: "Abonelik" }).getAttribute("href"),
    ).toBe("/app/billing");
  });

  it("marks the open request and lets the owner take it back", () => {
    render(
      <PlansView
        line={lineDefinitions.universal}
        catalog={catalog}
        currentPlanId="team"
        canRequest
        request={{
          id: "r1",
          planId: "scale",
          planName: "Scale",
          createdAt: "2026-12-10T09:00:00Z",
        }}
      />,
    );
    const scale = screen.getByRole("listitem", { name: "Scale" });
    expect(
      within(scale).getByText("Talep edildi · Cael inceliyor"),
    ).toBeTruthy();
    expect(within(scale).queryByRole("button")).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(
      /Scale planı için talebiniz 10 Aralık tarihinde gönderildi/,
    );
    expect(screen.getByRole("button", { name: "Talebi geri al" })).toBeTruthy();
  });

  it("tells other members that the owner or an admin asks", () => {
    render(
      <PlansView
        line={lineDefinitions.universal}
        catalog={catalog}
        currentPlanId="team"
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Bu planı talep et" }),
    ).toBeNull();
    expect(
      screen.getAllByText(
        "Plan talebini hesap sahibi veya yönetici gönderebilir.",
      ),
    ).toHaveLength(2);
  });

  it("asks a pending account to request its first plan", () => {
    render(
      <PlansView
        line={lineDefinitions.universal}
        catalog={catalog}
        currentPlanId="manual_default"
        planName="Plan bekliyor"
        pending
        canRequest
      />,
    );
    expect(screen.getByText(/Hesabınız plan bekliyor/)).toBeTruthy();
    expect(screen.queryByText("Mevcut planınız")).toBeNull();
    expect(
      screen.getAllByRole("button", { name: "Bu planı talep et" }),
    ).toHaveLength(3);
  });

  it("reports an unavailable catalog without claiming no plans exist", () => {
    render(<PlansView line={lineDefinitions.universal} catalog={null} />);
    expect(
      screen.getByRole("heading", { name: "Planlar şu anda yüklenemedi" }),
    ).toBeTruthy();
    expect(
      screen.queryByText(/yayında hazır bir plan yok|ücretsiz/i),
    ).toBeNull();
  });

  it("asks for an offer when no plan is published", () => {
    render(
      <PlansView
        line={lineDefinitions.universal}
        catalog={{ plans: [], addons: [] }}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Planlar teklifle belirlenir" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Teklif isteyin/ }).getAttribute("href"),
    ).toBe("/contact?topic=sales");
    expect(
      screen.getByRole("link", { name: "Demo planlayın" }).getAttribute("href"),
    ).toBe("/start-free");
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByText(/\d+\s*(₺|\$|€)|(₺|\$|€)\s*\d/)).toBeNull();
    expect(screen.queryByText(/Ücretsiz/)).toBeNull();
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
