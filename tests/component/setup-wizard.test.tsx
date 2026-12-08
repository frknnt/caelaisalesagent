import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/app/setup/actions", () => ({
  startSetup: vi.fn(async () => ({ error: null })),
  savePersonality: vi.fn(async () => ({ error: null })),
  saveLook: vi.fn(async () => ({ error: null })),
  markInstalled: vi.fn(async () => ({ error: null })),
}));
vi.mock("@/app/app/agent/actions", () => ({
  previewAgentDraft: vi.fn(async () => ({
    result: { reply: "Önizleme yanıtı", handoff: false, simulated: true },
    error: null,
  })),
}));

import { KnowledgeStep } from "@/app/app/setup/_components/KnowledgeStep";
import { LaunchStep } from "@/app/app/setup/_components/LaunchStep";
import {
  WidgetPreview,
  contrastText,
} from "@/app/app/setup/_components/WidgetPreview";

describe("setup wizard", () => {
  it("asks an e-commerce owner for the store platform first", () => {
    const { container } = render(
      <KnowledgeStep
        line="ecommerce"
        lineLabel="E-ticaret"
        defaultSiteName="Mağaza"
        canCreate
      />,
    );
    expect(
      screen.getByRole("heading", {
        name: "Hangi mağaza platformunu kullanıyorsunuz?",
      }),
    ).toBeTruthy();
    expect(screen.getByText(/Doğrudan bağlantılar planlanıyor/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Shopify/ }));

    expect(screen.getByLabelText("Web sitenizin adresi")).toBeTruthy();
    expect(screen.getByText("Doğrudan bağlantı planlanıyor")).toBeTruthy();
    expect(
      container.querySelector<HTMLInputElement>('input[name="platform"]')
        ?.value,
    ).toBe("shopify");
    expect(
      screen.getByRole("navigation", { name: "Kurulum adımları" }),
    ).toBeTruthy();
  });

  it("lets a business without a website start from text", () => {
    render(
      <KnowledgeStep
        line="universal"
        lineLabel="Genel"
        defaultSiteName="Ajans"
        canCreate
      />,
    );
    expect(screen.queryByText(/platformunu/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: /Metin veya SSS ile oluşturun/ }),
    );
    expect(screen.getByLabelText("İşletmenizi anlatın")).toBeTruthy();
    expect(screen.queryByLabelText("Web sitenizin adresi")).toBeNull();
  });

  it("tells a member without the role why they cannot create", () => {
    render(
      <KnowledgeStep
        line="universal"
        lineLabel="Genel"
        defaultSiteName="Ajans"
        canCreate={false}
      />,
    );
    expect(screen.getByRole("note").textContent).toMatch(/yalnız/);
    expect(
      screen.getByRole("button", { name: "Temsilcimi oluştur" }),
    ).toHaveProperty("disabled", true);
  });

  it("keeps header text readable on light and dark colors", () => {
    expect(contrastText("#0b0c0f")).toBe("#ffffff");
    expect(contrastText("#fde047")).toBe("#0b0c0f");
    render(
      <WidgetPreview
        name="Örnek Asistanı"
        welcome="Merhaba"
        starters={["Kargo"]}
        accent="#1d4ed8"
      />,
    );
    const preview = screen.getByRole("figure", { name: "Widget önizlemesi" });
    expect(within(preview).getByText("Kargo")).toBeTruthy();
  });

  it("shows the install code with guides, or explains why there is none", () => {
    const props = {
      siteId: "5d240891-825f-4d76-b68b-4c8db5988df8",
      versionId: "6d240891-825f-4d76-b68b-4c8db5988df8",
      name: "Örnek Asistanı",
      welcome: "Merhaba",
      starters: ["Kargo"],
      accent: "#1d4ed8",
      canInstall: true,
    };
    const { unmount } = render(
      <LaunchStep
        {...props}
        snippet='<script data-site-key="cael_pk_x"></script>'
        hostname="ornek.com"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Devam et" }));
    expect(screen.getByText(/cael_pk_x/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Shopify" }));
    expect(screen.getByText(/theme.liquid/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tamam, sitemde" })).toBeTruthy();
    unmount();

    render(<LaunchStep {...props} snippet={null} hostname={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Devam et" }));
    expect(
      screen.getByText("Kurulum kodu için bir web sitesi gerekir"),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tamam, sitemde" })).toBeNull();
  });
});
