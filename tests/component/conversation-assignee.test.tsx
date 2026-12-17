import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const assignConversationMember = vi.fn();
vi.mock("@/app/app/inbox/actions", () => ({
  assignConversationMember: (...args: unknown[]) =>
    assignConversationMember(...args),
}));

import { ConversationAssignee } from "@/app/app/inbox/_components/ConversationAssignee";

const members = [
  {
    userId: "a0000000-0000-4000-8000-000000000011",
    name: "Furkan Toprak",
    role: "owner",
    isCurrentUser: true,
  },
  {
    userId: "a0000000-0000-4000-8000-000000000022",
    name: "Ayşe Yılmaz",
    role: "sales",
    isCurrentUser: false,
  },
];

describe("ConversationAssignee", () => {
  it("lists team members with seat quota and assigns or unassigns a member", async () => {
    assignConversationMember.mockResolvedValue({
      ok: true,
      assignedTo: "a0000000-0000-4000-8000-000000000022",
    });

    render(
      <ConversationAssignee
        conversationId="a0000000-0000-4000-8000-000000000001"
        initialAssignedTo={null}
        initialAssignedName={null}
        members={members}
        seatQuota={{ used: 2, limit: 5 }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Atanan kişi: Atanmamış" }),
    );

    expect(screen.getByText("2 / 5 koltuk")).toBeTruthy();
    expect(screen.getByText("Ekip üyelerini yönet")).toBeTruthy();

    fireEvent.click(screen.getByRole("option", { name: /Ayşe Yılmaz/ }));

    await waitFor(() => {
      expect(assignConversationMember).toHaveBeenCalledWith(
        "a0000000-0000-4000-8000-000000000001",
        "a0000000-0000-4000-8000-000000000022",
      );
      expect(
        screen.getByRole("button", { name: "Atanan kişi: Ayşe Yılmaz" }),
      ).toBeTruthy();
    });
  });

  it("shows plan upgrade link when the plan seat limit is reached", () => {
    render(
      <ConversationAssignee
        conversationId="a0000000-0000-4000-8000-000000000001"
        initialAssignedTo="a0000000-0000-4000-8000-000000000011"
        initialAssignedName="Furkan Toprak"
        members={[members[0]!]}
        seatQuota={{ used: 1, limit: 1 }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Atanan kişi: Furkan Toprak" }),
    );
    expect(screen.getByText("1 / 1 koltuk")).toBeTruthy();
    expect(
      screen.getByText("Paket kişi sınırı doldu · Planı yükselt"),
    ).toBeTruthy();
  });
});
