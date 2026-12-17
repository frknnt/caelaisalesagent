import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let mockPathname = "/app";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

import { ShellFrame } from "@/app/app/_components/ShellFrame";

describe("ShellFrame two-stage navigation", () => {
  it("renders only the account hub bar on /app with Temsilciler, Hesap ayarları, Abonelik and Yardım merkezi", () => {
    mockPathname = "/app";
    const { container } = render(
      <ShellFrame
        viewer={{ isAdmin: true, isAgency: false, canInbox: true }}
        userMenuRail={<div>rail-user</div>}
        userMenuBar={<div>bar-user</div>}
      >
        <div>hub-content</div>
      </ShellFrame>,
    );

    expect(
      container
        .querySelector("[data-app-shell]")
        ?.getAttribute("data-shell-mode"),
    ).toBe("hub");
    const nav = screen.getByRole("navigation", { name: "Hesap menüsü" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Temsilciler", "/app"],
      ["Hesap ayarları", "/app/account"],
      ["Abonelik", "/app/billing"],
      ["Yardım merkezi", "/support"],
    ]);
    expect(
      within(nav)
        .getByRole("link", { name: "Temsilciler" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.queryByRole("navigation", { name: "Çalışma alanı" }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /Asistan menüsü/ })).toBeNull();
  });

  it("keeps hub mode on /app/account and /app/billing with the active link marked", () => {
    mockPathname = "/app/account";
    const { rerender, container } = render(
      <ShellFrame
        viewer={{ isAdmin: true, isAgency: false, canInbox: true }}
        userMenuRail={null}
        userMenuBar={null}
      >
        <div>account-content</div>
      </ShellFrame>,
    );

    expect(
      container
        .querySelector("[data-app-shell]")
        ?.getAttribute("data-shell-mode"),
    ).toBe("hub");
    expect(
      screen
        .getByRole("link", { name: "Hesap ayarları" })
        .getAttribute("aria-current"),
    ).toBe("page");

    mockPathname = "/app/billing";
    rerender(
      <ShellFrame
        viewer={{ isAdmin: true, isAgency: false, canInbox: true }}
        userMenuRail={null}
        userMenuBar={null}
      >
        <div>billing-content</div>
      </ShellFrame>,
    );

    expect(
      container
        .querySelector("[data-app-shell]")
        ?.getAttribute("data-shell-mode"),
    ).toBe("hub");
    expect(
      screen
        .getByRole("link", { name: "Abonelik" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("renders the full workspace rail, top hub links, section-named menu and icon strip inside a chatbot route", () => {
    Element.prototype.scrollIntoView ??= () => {};
    mockPathname = "/app/appearance";
    const { container } = render(
      <ShellFrame
        viewer={{ isAdmin: false, isAgency: false, canInbox: true }}
        userMenuRail={<div>rail-user</div>}
        userMenuBar={<div>bar-user</div>}
      >
        <div>bot-content</div>
      </ShellFrame>,
    );

    expect(
      container
        .querySelector("[data-app-shell]")
        ?.getAttribute("data-shell-mode"),
    ).toBe("workspace");
    expect(
      screen.getByRole("navigation", { name: "Hesap menüsü" }),
    ).toBeTruthy();
    expect(
      screen.getAllByRole("navigation", { name: "Çalışma alanı" }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: "Asistan menüsü, şu an: Temsilci" }),
    ).toBeTruthy();
    const strip = screen.getByRole("navigation", { name: "Temsilci" });
    expect(
      within(strip)
        .getByRole("link", { name: "Görünüm" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(within(strip).getByRole("link", { name: "Eğitim" })).toBeTruthy();
    expect(screen.getByText("bot-content")).toBeTruthy();
  });
});
