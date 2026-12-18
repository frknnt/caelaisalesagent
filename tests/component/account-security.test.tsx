import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const startMfaEnrollment = vi.fn();
const verifyMfaEnrollment = vi.fn();
const disableMfaFactor = vi.fn();
const updateAccountPassword = vi.fn();

vi.mock("@/app/app/account/actions", () => ({
  startMfaEnrollment: (...args: unknown[]) => startMfaEnrollment(...args),
  verifyMfaEnrollment: (...args: unknown[]) => verifyMfaEnrollment(...args),
  disableMfaFactor: (...args: unknown[]) => disableMfaFactor(...args),
  updateAccountPassword: (...args: unknown[]) => updateAccountPassword(...args),
}));

import { MfaSettingsPanel } from "@/app/app/account/_components/MfaSettingsPanel";
import { PasswordChangeForm } from "@/app/app/account/_components/PasswordChangeForm";

describe("account security controls", () => {
  it("renders password change inputs with visibility toggles", () => {
    render(<PasswordChangeForm />);
    const current = screen.getByLabelText("Mevcut şifre");
    expect(current.getAttribute("type")).toBe("password");
    fireEvent.click(
      screen.getByRole("button", { name: "Mevcut şifre göster" }),
    );
    expect(current.getAttribute("type")).toBe("text");
    expect(screen.getByLabelText("Yeni şifre")).toBeTruthy();
    expect(screen.getByLabelText("Yeni şifre tekrar")).toBeTruthy();
  });

  it("enrolls and verifies a TOTP MFA factor", async () => {
    startMfaEnrollment.mockResolvedValue({
      ok: true,
      factorId: "factor-1",
      qrCode: "data:image/svg+xml;utf-8,<svg></svg>",
      secret: "JBSWY3DPEHPK3PXP",
    });
    verifyMfaEnrollment.mockResolvedValue({ ok: true, error: null });

    render(<MfaSettingsPanel factors={[]} />);
    expect(screen.getByText("Etkin değil")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", {
        name: "İki adımlı doğrulamayı etkinleştir",
      }),
    );

    await waitFor(() => {
      expect(screen.getByAltText("İki adımlı doğrulama QR kodu")).toBeTruthy();
    });
    expect(screen.getByText("JBSWY3DPEHPK3PXP")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/6 haneli kodu girin/), {
      target: { value: "123456" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Doğrula ve etkinleştir" }),
    );

    await waitFor(() => {
      expect(verifyMfaEnrollment).toHaveBeenCalledWith("factor-1", "123456");
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("allows disabling an already verified MFA factor", async () => {
    disableMfaFactor.mockResolvedValue({ ok: true, error: null });

    render(
      <MfaSettingsPanel
        factors={[
          {
            id: "factor-verified",
            friendlyName: "Cael Doğrulayıcı",
            createdAt: "2026-12-11T10:00:00Z",
          },
        ]}
      />,
    );

    expect(screen.getByText("Etkin")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Devre dışı bırak" }));

    await waitFor(() => {
      expect(disableMfaFactor).toHaveBeenCalledWith("factor-verified");
    });
  });
});
