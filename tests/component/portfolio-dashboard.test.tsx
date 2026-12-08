import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/app/portfolio/actions", () => ({
  cloneTemplateAction: vi.fn(),
}));

import { PortfolioDashboard } from "@/app/app/portfolio/_components/PortfolioDashboard";

describe("P3.1 portfolio dashboard", () => {
  it("renders the hierarchy, metrics, template clone and empty approvals", () => {
    render(
      <PortfolioDashboard
        data={{
          agency: { id: "agency-a", name: "Cael Agency" },
          metrics: {
            clients: 1,
            sites: 1,
            activeClients: 1,
            pendingApprovals: 0,
          },
          clients: [
            {
              organizationId: "org-a",
              name: "Acme",
              status: "active",
              sites: [
                {
                  id: "site-a",
                  name: "Acme main",
                  active: true,
                  domain: "acme.example.test",
                },
              ],
            },
          ],
          templates: [
            { id: "template-a", name: "Starter workspace", version: 1 },
          ],
          approvals: [],
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Cael Agency" })).toBeTruthy();
    expect(screen.getByText("Ajans → müşteri → site")).toBeTruthy();
    expect(
      screen.getByText("Acme main · Yayında · acme.example.test"),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Çalışma alanını kopyala" }),
    ).toBeTruthy();
    expect(screen.getByText("Henüz onay isteği yok.")).toBeTruthy();
  });

  it("renders the safe no-workspace state", () => {
    render(
      <PortfolioDashboard
        data={{
          agency: null,
          metrics: {
            clients: 0,
            sites: 0,
            activeClients: 0,
            pendingApprovals: 0,
          },
          clients: [],
          templates: [],
          approvals: [],
        }}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Ajans çalışma alanı yok" }),
    ).toBeTruthy();
  });
});
