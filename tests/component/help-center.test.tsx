import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HelpCenterDirectory } from "@/app/support/_components/HelpCenterDirectory";
import { findHelpGuide, helpCategories } from "@/data/help-center";

describe("HelpCenterDirectory", () => {
  it("links every guide to an internal /support/[slug] article and never to /app", () => {
    render(<HelpCenterDirectory categories={helpCategories} />);

    const links = screen.getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const href = link.getAttribute("href") ?? "";
      expect(href.startsWith("/support/")).toBe(true);
      expect(href.startsWith("/app")).toBe(false);
    }
    expect(findHelpGuide("ilk-temsilciyi-kurma")?.guide.title).toContain(
      "İlk temsilcinizi",
    );
  });

  it("filters guides by search query and category tab with empty-state reset", () => {
    render(<HelpCenterDirectory categories={helpCategories} />);

    fireEvent.change(screen.getByLabelText("Yardım merkezinde ara"), {
      target: { value: "2FA" },
    });

    expect(
      screen.getByRole("link", {
        name: /Şifre yenileme ve iki adımlı doğrulama \(2FA\)/,
      }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Başlangıç ve kurulum" }),
    ).toBeNull();

    fireEvent.change(screen.getByLabelText("Yardım merkezinde ara"), {
      target: { value: "" },
    });
    fireEvent.click(
      screen.getByRole("tab", { name: "Bilgi kaynakları ve doğruluk" }),
    );
    expect(
      screen.getByRole("heading", { name: "Bilgi kaynakları ve doğruluk" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Potansiyel müşteri ve formlar" }),
    ).toBeNull();

    fireEvent.change(screen.getByLabelText("Yardım merkezinde ara"), {
      target: { value: "olmayan-konu-xyz" },
    });
    expect(screen.getByText("Eşleşen rehber bulunamadı")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Filtreyi sıfırla" }));
    expect(
      screen.getByRole("heading", { name: "Potansiyel müşteri ve formlar" }),
    ).toBeTruthy();
  });
});
