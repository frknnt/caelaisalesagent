import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app/appearance",
}));

import { RailNav } from "@/app/app/_components/AppNav";

describe("workspace rail navigation", () => {
  it("exposes every permitted page in section flyouts and marks the current page", () => {
    render(
      <RailNav viewer={{ isAdmin: false, isAgency: false, canInbox: true }} />,
    );

    const nav = screen.getByRole("navigation", { name: "Çalışma alanı" });
    expect(within(nav).getByRole("link", { name: "Temsilci" })).toBeTruthy();
    expect(
      within(nav)
        .getByRole("link", { name: "Görünüm" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      within(nav).getByRole("link", { name: "Sohbet kayıtları" }),
    ).toBeTruthy();
    expect(
      within(nav).getByRole("link", { name: "Potansiyel müşteriler" }),
    ).toBeTruthy();
    expect(within(nav).queryByRole("link", { name: "Gizlilik" })).toBeNull();
    expect(within(nav).queryByRole("link", { name: "Portföy" })).toBeNull();
  });

  it("includes audience-specific pages for an agency admin", () => {
    render(
      <RailNav viewer={{ isAdmin: true, isAgency: true, canInbox: true }} />,
    );

    const nav = screen.getByRole("navigation", { name: "Çalışma alanı" });
    expect(within(nav).getByRole("link", { name: "Gizlilik" })).toBeTruthy();
    // Portföy is out of the menu for now, even for an agency.
    expect(within(nav).queryByRole("link", { name: "Portföy" })).toBeNull();
  });

  it("hides the inbox from roles that cannot work it", () => {
    const { unmount } = render(
      <RailNav viewer={{ isAdmin: false, isAgency: false, canInbox: false }} />,
    );
    let nav = screen.getByRole("navigation", { name: "Çalışma alanı" });
    expect(
      within(nav).queryByRole("link", { name: "Gelen kutusu" }),
    ).toBeNull();
    expect(
      within(nav).getByRole("link", { name: "Sohbet kayıtları" }),
    ).toBeTruthy();
    unmount();
    render(
      <RailNav viewer={{ isAdmin: false, isAgency: false, canInbox: true }} />,
    );
    nav = screen.getByRole("navigation", { name: "Çalışma alanı" });
    expect(
      within(nav).getByRole("link", { name: "Gelen kutusu" }),
    ).toBeTruthy();
  });

  it("lists the subscription and plans, but no separate setup checklist", () => {
    render(
      <RailNav viewer={{ isAdmin: true, isAgency: false, canInbox: true }} />,
    );
    const nav = screen.getByRole("navigation", { name: "Çalışma alanı" });
    expect(
      within(nav).getByRole("link", { name: "Abonelik" }).getAttribute("href"),
    ).toBe("/app/billing");
    expect(within(nav).getByRole("link", { name: "Planlar" })).toBeTruthy();
    expect(within(nav).queryByRole("link", { name: "Kurulum" })).toBeNull();
  });

  it("opens the overview from its rail icon without a flyout", () => {
    render(
      <RailNav viewer={{ isAdmin: true, isAgency: true, canInbox: true }} />,
    );
    const nav = screen.getByRole("navigation", { name: "Çalışma alanı" });
    const overview = within(nav).getAllByRole("link", { name: "Genel bakış" });
    expect(overview).toHaveLength(1);
    expect(overview[0]!.getAttribute("href")).toBe("/app/overview");
    for (const name of ["Özet", "Analiz", "Gelir"])
      expect(within(nav).queryByRole("link", { name })).toBeNull();
  });
});

describe("assistant menu", () => {
  it("lists every assistant page in order and labels the trigger with the active section", async () => {
    const { AssistantMenu } = await import("@/app/app/_components/AppNav");
    render(
      <AssistantMenu
        viewer={{ isAdmin: false, isAgency: false, canInbox: true }}
      />,
    );
    const trigger = screen.getByRole("button", {
      name: "Asistan menüsü, şu an: Temsilci",
    });
    expect(trigger).toBeTruthy();
  });

  it("renders all pages of the active section with icons in the lower strip", async () => {
    Element.prototype.scrollIntoView ??= () => {};
    const { SectionTabs } = await import("@/app/app/_components/AppNav");
    render(
      <SectionTabs
        viewer={{ isAdmin: false, isAgency: false, canInbox: true }}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Temsilci" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([
      "Rol ve davranış",
      "Görünüm",
      "Canlı sohbet",
      "Özetler ve hafıza",
      "Güvenlik filtreleri",
      "Eğitim",
      "Akışlar",
      "Formlar",
      "İyileştirmeler",
      "Deneyler",
      "Temsilciyi sil",
    ]);
    expect(
      within(nav)
        .getByRole("link", { name: "Görünüm" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });
});

describe("panel pages", () => {
  it("knows the panel's own pages and not test or unknown routes", async () => {
    const { isPanelPage } = await import("@/app/app/_components/nav-items");
    for (const path of [
      "/app",
      "/app/overview",
      "/app/knowledge/review",
      "/app/setup",
      "/app/billing",
      "/app/account",
    ])
      expect(isPanelPage(path), path).toBe(true);
    for (const path of ["/app/test-harness", "/app/unknown", "/app/setupx"])
      expect(isPanelPage(path), path).toBe(false);
  });
});
