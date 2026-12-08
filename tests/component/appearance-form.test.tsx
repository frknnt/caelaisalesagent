import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/app/appearance/actions", () => ({
  saveAppearance: vi.fn(async () => ({ error: null, savedAt: null })),
}));

import { AppearanceForm } from "@/app/app/appearance/_components/AppearanceForm";

const look = {
  accent: "#0b0c0f",
  position: "bottom-right" as const,
  subtitle: "",
  starters: ["Kargo ne zaman gelir?"],
  launcherLabel: "",
  offsetX: 0,
  offsetY: 0,
};

describe("appearance form", () => {
  it("shows the saved look and previews every change", () => {
    render(
      <AppearanceForm
        siteId="5d240891-825f-4d76-b68b-4c8db5988df8"
        agentName="Mağaza Asistanı"
        welcome="Merhaba, ben bir yapay zeka asistanıyım."
        initial={look}
        canEdit
      />,
    );
    expect(screen.getByLabelText("Başlatıcı 1")).toHaveProperty(
      "value",
      "Kargo ne zaman gelir?",
    );
    fireEvent.change(screen.getByLabelText("Alt başlık"), {
      target: { value: "Genelde hemen yanıtlar" },
    });
    fireEvent.change(screen.getByLabelText("Sohbet düğmesi yazısı"), {
      target: { value: "Sorunuz mu var?" },
    });
    fireEvent.change(screen.getByLabelText("Yandan ek boşluk (px)"), {
      target: { value: "24" },
    });
    fireEvent.click(screen.getByLabelText("Sol alt"));

    const preview = screen.getByRole("figure", { name: "Widget önizlemesi" });
    expect(preview.textContent).toContain("Genelde hemen yanıtlar");
    expect(preview.textContent).toContain("Kargo ne zaman gelir?");
    expect(screen.getByText("Sorunuz mu var?")).toBeTruthy();
    expect(
      screen.getByText("Sohbet düğmesi: soldan 40 px, alttan 16 px."),
    ).toBeTruthy();
    expect(screen.getByText("Planlanan")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Görünümü kaydet" }),
    ).toBeTruthy();
  });

  it("is read-only for members who cannot change the agent", () => {
    render(
      <AppearanceForm
        siteId="5d240891-825f-4d76-b68b-4c8db5988df8"
        agentName="Mağaza Asistanı"
        welcome=""
        initial={look}
        canEdit={false}
      />,
    );
    // A disabled fieldset disables its fields without setting their property.
    expect(screen.getByLabelText("Alt başlık").matches(":disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "Görünümü kaydet" })).toBe(
      null,
    );
    expect(screen.getByText(/yalnız sahip, yönetici veya editör/)).toBeTruthy();
  });
});
