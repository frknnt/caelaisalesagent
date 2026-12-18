import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SettingsPageHeader } from "@/app/app/_components/SettingsPageHeader";

describe("settings page header", () => {
  it("keeps the shared heading and never offers switching assistants", () => {
    render(
      <SettingsPageHeader
        siteName="Cael Digital"
        title="Rol ve davranış"
        description="Temsilcinizin davranışını düzenleyin."
        sites={[
          { id: "site-a", name: "Ana site" },
          { id: "site-b", name: "İkinci site" },
        ]}
        activeSiteId="site-b"
        basePath="/app/agent"
        actions={<button type="button">Yeni ayar</button>}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Rol ve davranış" }),
    ).toBeDefined();
    expect(screen.getByText("Cael Digital")).toBeDefined();
    expect(screen.queryByRole("navigation", { name: "Site seç" })).toBeNull();
    expect(screen.queryByRole("link", { name: "İkinci site" })).toBeNull();
    expect(screen.getByRole("button", { name: "Yeni ayar" })).toBeDefined();
  });

  it("does not render site navigation for one site", () => {
    render(
      <SettingsPageHeader
        siteName="Tek site"
        title="Formlar"
        description="Form ayarları"
        sites={[{ id: "site-a", name: "Tek site" }]}
        activeSiteId="site-a"
        basePath="/app/conversions"
      />,
    );

    expect(screen.queryByRole("navigation", { name: "Site seç" })).toBeNull();
  });
});
