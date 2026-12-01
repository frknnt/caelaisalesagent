import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import ConversionError from "@/app/app/conversions/error";
import ConversionLoading from "@/app/app/conversions/loading";
import { SchemaEditor } from "@/app/app/conversions/_components/SchemaEditor";

describe("P2.1 conversion editor states", () => {
  afterEach(() => vi.restoreAllMocks());

  it("announces loading and keeps route errors private", async () => {
    const loading = render(<ConversionLoading />);
    expect(
      loading.container.querySelector('[aria-busy="true"]'),
    ).not.toBeNull();
    loading.unmount();
    const reset = vi.fn();
    const user = userEvent.setup();
    const error = render(
      <ConversionError error={new Error("database secret")} reset={reset} />,
    );
    expect(error.getByRole("alert").textContent).not.toContain(
      "database secret",
    );
    await user.click(error.getByRole("button", { name: "Try Again" }));
    expect(reset).toHaveBeenCalledOnce();
  });

  it("adds, reorders and previews fields without a visual canvas", async () => {
    const user = userEvent.setup();
    render(<SchemaEditor />);
    await user.click(screen.getByRole("button", { name: "+ phone" }));
    expect(screen.getByDisplayValue("New phone field")).toBeDefined();
    const moveUp = screen.getAllByRole("button", { name: "Move up" }).at(-1)!;
    await user.click(moveUp);
    await user.click(screen.getByRole("button", { name: "Preview form" }));
    expect(screen.getByRole("region", { name: "Form preview" })).toBeDefined();
  });
});
