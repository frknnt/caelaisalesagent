import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/app/business/actions", () => ({
  chooseAssistantLine: vi.fn(),
}));

import { LineChooser } from "@/app/app/_components/LineChooser";
import { chooseAssistantLine } from "@/app/app/business/actions";

const choose = vi.mocked(chooseAssistantLine);

describe("LineChooser", () => {
  beforeEach(() => choose.mockReset());

  it("shows three lines, honest planned tags and no free-plan promise", () => {
    render(<LineChooser />);
    for (const name of ["Genel", "E-ticaret", "Konaklama"])
      expect(screen.getByRole("heading", { name })).toBeTruthy();
    expect(screen.getAllByText("Planlanan")).toHaveLength(3);
    expect(screen.getByText(/Planınızı Cael ekibi atar/)).toBeTruthy();
    expect(screen.queryByText(/ücretsiz|Kredi kartı gerekmez/i)).toBeNull();
  });

  it("saves the pressed line with the keyboard and reports it", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    choose.mockResolvedValue({
      status: "saved",
      message: "E-ticaret seçildi.",
      line: "ecommerce",
    });
    render(<LineChooser onSaved={onSaved} />);

    const button = screen.getByRole("button", { name: /E-ticareti seç/ });
    button.focus();
    await user.keyboard("{Enter}");

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("ecommerce"));
    const form = choose.mock.calls[0]![1];
    expect(form.get("line")).toBe("ecommerce");
    expect(
      screen.getByRole("button", { name: "Şu anki seçim" }),
    ).toHaveProperty("disabled", true);
  });

  it("keeps the choice open and shows the error when saving fails", async () => {
    const user = userEvent.setup();
    choose.mockResolvedValue({
      status: "error",
      message: "Seçiminiz kaydedilemedi.",
    });
    render(<LineChooser current="universal" />);
    await user.click(screen.getByRole("button", { name: /Konaklamayı seç/ }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "kaydedilemedi",
    );
    expect(
      screen.getByRole("button", { name: /Konaklamayı seç/ }),
    ).toHaveProperty("disabled", false);
  });

  it("marks the current line and does not offer it again", () => {
    render(<LineChooser current="hospitality" />);
    expect(screen.getByText("Seçili")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Şu anki seçim" }),
    ).toHaveProperty("disabled", true);
  });
});
