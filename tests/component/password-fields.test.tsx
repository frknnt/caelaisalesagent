import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import {
  PasswordFields,
  PasswordInput,
  passwordMismatchMessage,
} from "@/components/forms/PasswordFields";

function renderFields() {
  render(
    <form>
      <PasswordFields />
    </form>,
  );
  return {
    password: screen.getByLabelText("Yeni şifre", {
      exact: true,
    }) as HTMLInputElement,
    repeat: screen.getByLabelText("Yeni şifre tekrar", {
      exact: true,
    }) as HTMLInputElement,
  };
}

describe("PasswordFields", () => {
  it("hides both passwords until their own toggle is pressed", async () => {
    const user = userEvent.setup();
    const { password, repeat } = renderFields();
    expect(password.type).toBe("password");
    expect(repeat.type).toBe("password");

    const toggle = screen.getByRole("button", { name: "Yeni şifreyi göster" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(password.type).toBe("text");
    expect(repeat.type).toBe("password");

    await user.click(toggle);
    expect(password.type).toBe("password");

    await user.click(
      screen.getByRole("button", { name: "Yeni şifre tekrarını göster" }),
    );
    expect(repeat.type).toBe("text");
  });

  it("blocks the form until the repeat matches the password", async () => {
    const user = userEvent.setup();
    const { password, repeat } = renderFields();
    await user.type(password, "correct horse");
    await user.type(repeat, "correct hors");
    expect(repeat.validationMessage).toBe(passwordMismatchMessage);
    expect(repeat.checkValidity()).toBe(false);

    await user.type(repeat, "e");
    expect(repeat.checkValidity()).toBe(true);

    // Changing the first password after the repeat is checked again.
    await user.type(password, "!");
    expect(repeat.checkValidity()).toBe(false);
  });

  it("asks for both fields", () => {
    const { password, repeat } = renderFields();
    expect(password.required).toBe(true);
    expect(repeat.required).toBe(true);
    expect(password.name).toBe("password");
    expect(repeat.name).toBe("password_confirm");
  });

  it("offers new-password autofill and the minimum length when setting one", () => {
    render(
      <form>
        <PasswordFields minLength={8} />
      </form>,
    );
    for (const label of ["Yeni şifre", "Yeni şifre tekrar"]) {
      const input = screen.getByLabelText(label, {
        exact: true,
      }) as HTMLInputElement;
      expect(input.autocomplete).toBe("new-password");
      expect(input.minLength).toBe(8);
    }
  });
});

describe("PasswordInput", () => {
  it("asks for the password once, as the current password, with a toggle", async () => {
    const user = userEvent.setup();
    render(
      <form>
        <PasswordInput
          id="password"
          name="password"
          label="Şifre"
          toggleLabel="Şifreyi"
        />
      </form>,
    );
    const input = screen.getByLabelText("Şifre", {
      exact: true,
    }) as HTMLInputElement;
    expect(input.autocomplete).toBe("current-password");
    expect(input.required).toBe(true);
    expect(screen.queryByLabelText(/tekrar/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Şifreyi göster" }));
    expect(input.type).toBe("text");
  });
});
