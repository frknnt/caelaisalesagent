import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const addConversationTag = vi.fn();
const removeConversationTag = vi.fn();
vi.mock("@/app/app/inbox/actions", () => ({
  addConversationTag: (...args: unknown[]) => addConversationTag(...args),
  removeConversationTag: (...args: unknown[]) => removeConversationTag(...args),
}));

import { ConversationTags } from "@/app/app/inbox/_components/ConversationTags";

describe("ConversationTags", () => {
  it("adds preset and custom tags and removes existing tags", async () => {
    addConversationTag.mockResolvedValue({
      ok: true,
      tags: ["Müşteri temsilcisi istedi"],
    });
    removeConversationTag.mockResolvedValue({ ok: true, tags: [] });

    render(
      <ConversationTags
        conversationId="a0000000-0000-4000-8000-000000000001"
        initialTags={[]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Etiket ekle" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Müşteri temsilcisi istedi" }),
    );

    await waitFor(() => {
      expect(addConversationTag).toHaveBeenCalledWith(
        "a0000000-0000-4000-8000-000000000001",
        "Müşteri temsilcisi istedi",
      );
      const removeButton = screen.getByRole("button", {
        name: "Müşteri temsilcisi istedi etiketini kaldır",
      }) as HTMLButtonElement;
      expect(removeButton.disabled).toBe(false);
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Müşteri temsilcisi istedi etiketini kaldır",
      }),
    );

    await waitFor(() => {
      expect(removeConversationTag).toHaveBeenCalledWith(
        "a0000000-0000-4000-8000-000000000001",
        "Müşteri temsilcisi istedi",
      );
    });
  });

  it("lets the operator create a custom tag from the search box", async () => {
    addConversationTag.mockResolvedValue({
      ok: true,
      tags: ["VIP Müşteri"],
    });

    render(
      <ConversationTags
        conversationId="a0000000-0000-4000-8000-000000000001"
        initialTags={[]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Etiket ekle" }));
    fireEvent.change(
      screen.getByPlaceholderText("Etiket bulun veya oluşturun"),
      {
        target: { value: "VIP Müşteri" },
      },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /“VIP Müşteri” etiketini oluştur/ }),
    );

    await waitFor(() => {
      expect(addConversationTag).toHaveBeenCalledWith(
        "a0000000-0000-4000-8000-000000000001",
        "VIP Müşteri",
      );
    });
  });
});
