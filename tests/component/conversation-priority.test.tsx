import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const setConversationPriority = vi.fn();
vi.mock("@/app/app/inbox/actions", () => ({
  setConversationPriority: (...args: unknown[]) =>
    setConversationPriority(...args),
}));

import { ConversationPriority } from "@/app/app/inbox/_components/ConversationPriority";

describe("ConversationPriority", () => {
  it("lists all four priority levels with descriptions and persists selection", async () => {
    setConversationPriority.mockResolvedValue({ ok: true, priority: "urgent" });

    render(
      <ConversationPriority
        conversationId="a0000000-0000-4000-8000-000000000001"
        initialPriority="normal"
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Öncelik: Normal öncelik",
    });
    fireEvent.click(trigger);

    expect(screen.getByText("Bugün yanıtlanması gerekiyor")).toBeTruthy();
    expect(screen.getByText("Bir müşteri yanıt bekliyor")).toBeTruthy();
    expect(screen.getByText("Acele etmeden okuyup yanıtlayın")).toBeTruthy();
    expect(screen.getByText("Kimsenin yanıtlaması gerekmiyor")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("option", {
        name: /Acil öncelik.*Bugün yanıtlanması gerekiyor/,
      }),
    );

    await waitFor(() => {
      expect(setConversationPriority).toHaveBeenCalledWith(
        "a0000000-0000-4000-8000-000000000001",
        "urgent",
      );
      expect(
        screen.getByRole("button", { name: "Öncelik: Acil öncelik" }),
      ).toBeTruthy();
    });
  });

  it("reverts selection and surfaces an alert if saving fails", async () => {
    setConversationPriority.mockResolvedValue({
      ok: false,
      error: "Öncelik güncellenemedi.",
    });

    render(
      <ConversationPriority
        conversationId="a0000000-0000-4000-8000-000000000001"
        initialPriority="high"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Öncelik: Yüksek öncelik" }),
    );
    fireEvent.click(
      screen.getByRole("option", {
        name: /Düşük öncelik.*Kimsenin yanıtlaması gerekmiyor/,
      }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Öncelik güncellenemedi.",
      );
      expect(
        screen.getByRole("button", { name: "Öncelik: Yüksek öncelik" }),
      ).toBeTruthy();
    });
  });
});
