import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import AgentSettingsError from "@/app/app/agent/error";
import AgentSettingsLoading from "@/app/app/agent/loading";

describe("P1.6 agent settings route states", () => {
  afterEach(() => vi.restoreAllMocks());

  it("announces loading without depending on animation", () => {
    const { container } = render(<AgentSettingsLoading />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getByText("AI temsilcisi ayarları yükleniyor")).toBeDefined();
  });

  it("keeps error detail private and supports retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reset = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <AgentSettingsError error={new Error("database secret")} reset={reset} />,
    );
    expect(screen.getByRole("alert")).toBeDefined();
    expect(container.textContent).not.toContain("database secret");
    await user.click(screen.getByRole("button", { name: "Tekrar dene" }));
    expect(reset).toHaveBeenCalledOnce();
  });
});
