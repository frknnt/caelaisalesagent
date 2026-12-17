import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { RoleBehaviorEditor } from "@/app/app/agent/_components/RoleBehaviorEditor";

const props = {
  siteName: "cael.example",
  initialAgentName: "Cael Asistan",
  initialTone: "professional" as const,
  initialWelcomeMessage:
    "Merhaba, ben bir yapay zekâ asistanıyım. Size nasıl yardımcı olabilirim?",
  initialForbiddenTopics: ["hukuki tavsiye"],
  initialHandoffPolicy: "risk_or_request" as const,
  canManage: true,
};

describe("role behavior editor", () => {
  it("builds the real system prompt preview from editable preset fields", async () => {
    const user = userEvent.setup();
    render(
      <form>
        <RoleBehaviorEditor {...props} />
      </form>,
    );

    const panel = screen.getByRole("tabpanel", {
      name: "Oluşturulan istem önizlemesi",
    });
    expect(panel.textContent).toContain("cael.example sitesinin yapay zeka");
    expect(panel.textContent).toContain("Cael Asistan");
    expect(panel.textContent).toContain("hukuki tavsiye");

    await user.selectOptions(screen.getByLabelText("Rol"), "concise");
    expect(panel.textContent).toContain("Yanit tonu: concise.");

    await user.clear(screen.getByLabelText("Kapsam dışı konular"));
    await user.type(
      screen.getByLabelText("Kapsam dışı konular"),
      "kesin getiri vaadi",
    );
    expect(panel.textContent).toContain("kesin getiri vaadi");
  });

  it("keeps the base settings while custom limits are edited", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <form>
        <RoleBehaviorEditor {...props} />
      </form>,
    );

    await user.click(screen.getByRole("tab", { name: "Özel rol tanımı" }));
    expect(
      screen.getByRole("tabpanel", { name: "Özel rol tanımı" }),
    ).toBeTruthy();
    const custom = screen.getByLabelText("Özel kapsam ve davranış sınırları");
    await user.clear(custom);
    await user.type(custom, "Onaysız fiyat bilgisi");
    expect(custom).toHaveProperty("value", "Onaysız fiyat bilgisi");
    expect(
      container.querySelector<HTMLInputElement>(
        'input[type="hidden"][name="agentName"]',
      )?.value,
    ).toBe("Cael Asistan");
    expect(
      container.querySelector<HTMLInputElement>(
        'input[type="hidden"][name="tone"]',
      )?.value,
    ).toBe("professional");
  });

  it("is read-only without agent management permission", () => {
    render(<RoleBehaviorEditor {...props} canManage={false} />);
    const editor = screen.getByRole("region", { name: "Rol tanımı" });
    expect(
      within(editor).getByLabelText("AI temsilcisi adı").matches(":disabled"),
    ).toBe(true);
    expect(within(editor).getByLabelText("Rol").matches(":disabled")).toBe(
      true,
    );
  });
});
