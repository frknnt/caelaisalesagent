import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/customers/abc",
}));

import { AdminNav } from "@/app/admin/_components/AdminNav";
import { JustificationFields } from "@/app/admin/_components/JustificationFields";
import { visibleSections } from "@/lib/platform/roles";

describe("admin navigation", () => {
  it("shows a support member only their sections and marks the current one", () => {
    const items = visibleSections("platform_support").map(
      ({ key, href, label }) => ({ key, href, label }),
    );
    render(<AdminNav items={items} />);
    const nav = screen.getByRole("navigation", { name: "Yönetim menüsü" });
    expect(nav).toBeDefined();
    expect(screen.queryByRole("link", { name: "Personel" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Şablon onayı" })).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "Müşteriler" })
        .getAttribute("aria-current"),
    ).toBe("page");
    // The overview lives at /admin; it must not light up for sub-pages.
    expect(
      screen
        .getByRole("link", { name: "Genel bakış" })
        .getAttribute("aria-current"),
    ).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "Destek erişimi" })
        .getAttribute("aria-current"),
    ).toBeNull();
  });
});

describe("justification fields", () => {
  it("requires a reason type and a labelled justification", () => {
    render(
      <JustificationFields idPrefix="t" reasons={["UPGRADE", "DOWNGRADE"]} />,
    );
    const select = screen.getByLabelText("Gerekçe türü") as HTMLSelectElement;
    expect(select.required).toBe(true);
    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      "",
      "UPGRADE",
      "DOWNGRADE",
    ]);
    const text = screen.getByLabelText("Gerekçe") as HTMLTextAreaElement;
    expect(text.required).toBe(true);
    expect(text.minLength).toBe(10);
    expect(text.getAttribute("aria-describedby")).toBe("t-justification-hint");
  });
});
