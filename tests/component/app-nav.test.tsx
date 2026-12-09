import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app/appearance",
}));

import { RailNav } from "@/app/app/_components/AppNav";

describe("workspace rail navigation", () => {
  it("exposes every permitted page in section flyouts and marks the current page", () => {
    render(<RailNav viewer={{ isAdmin: false, isAgency: false }} />);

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
    render(<RailNav viewer={{ isAdmin: true, isAgency: true }} />);

    const nav = screen.getByRole("navigation", { name: "Çalışma alanı" });
    expect(within(nav).getByRole("link", { name: "Gizlilik" })).toBeTruthy();
    expect(within(nav).getByRole("link", { name: "Portföy" })).toBeTruthy();
  });
});

describe("assistant menu", () => {
  it("lists every assistant page in ChatLab's order and marks Ayarlar for Görünüm", async () => {
    const { AssistantMenu } = await import("@/app/app/_components/AppNav");
    render(<AssistantMenu />);
    const menu = screen.getByRole("navigation", { name: "Asistan sayfaları" });
    const labels = within(menu)
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(labels).toEqual([
      "Genel bakış",
      "Ayarlar",
      "Ses",
      "Bilgi",
      "Arama widget'ı",
      "Analiz",
      "Sohbet kayıtları",
      "Gelen kutusu",
      "Potansiyel müşteriler",
      "Ekip",
      "Bağlantılar",
      "Test ve yayın",
      "Tehlikeli bölge",
    ]);
    expect(
      within(menu)
        .getByRole("link", { name: "Ayarlar" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByText("Ayarlar", { selector: "summary span" }),
    ).toBeTruthy();
  });
});
