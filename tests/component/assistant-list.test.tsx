import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AssistantList } from "@/app/app/_components/overview/AssistantList";
import type { AssistantCard } from "@/lib/workspace/assistant-list";

const now = new Date("2026-12-11T12:00:00Z");

const sampleCard: AssistantCard = {
  siteId: "site-1",
  name: "Cael Digital Asistanı",
  siteName: "Cael Digital",
  line: "ecommerce",
  status: "live",
  model: "gpt-4.1-mini",
  updatedAt: "2026-12-11T10:00:00Z",
  conversations: 14,
  approvedSources: 5,
};

describe("AssistantList", () => {
  it("renders assistant cards and opens the create dialog when plan has room", () => {
    render(
      <AssistantList
        assistants={[sampleCard]}
        slots={{ limit: 3, remaining: 2, reached: false }}
        planName="Team"
        canCreate
        now={now}
      />,
    );

    const region = screen.getByRole("region", { name: "Temsilcilerim" });
    expect(within(region).getByText(/1 \/ 3/)).toBeTruthy();
    expect(
      within(region).getByText("2 temsilci daha ekleyebilirsiniz."),
    ).toBeTruthy();

    const link = within(region).getByRole("link", {
      name: /Cael Digital Asistanı/,
    });
    expect(link.getAttribute("href")).toBe("/app/overview?site=site-1");
    expect(within(link).getByText("Yayında")).toBeTruthy();
    expect(within(link).getByText("gpt-4.1-mini")).toBeTruthy();
    expect(within(link).getByText("E-ticaret · Cael Digital")).toBeTruthy();
    expect(within(link).getByText("14")).toBeTruthy();
    expect(within(link).getByText("5")).toBeTruthy();

    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    fireEvent.click(
      within(region).getByRole("button", { name: /Yeni temsilci/ }),
    );
    expect(
      screen.getByRole("link", { name: /Sihirbazla oluştur/ }),
    ).toHaveProperty("pathname", "/app/setup");
    expect(screen.queryByText("Temsilci sınırına ulaştınız")).toBeNull();
  });

  it("shows the upgrade tile and hides create when the plan limit is reached", () => {
    render(
      <AssistantList
        assistants={[
          { ...sampleCard, conversations: null, approvedSources: null },
        ]}
        slots={{ limit: 1, remaining: 0, reached: true }}
        planName="Build"
        canCreate
        now={now}
      />,
    );

    const region = screen.getByRole("region", { name: "Temsilcilerim" });
    expect(within(region).getByText(/1 \/ 1/)).toBeTruthy();
    expect(
      within(region).getByText("Temsilci sınırına ulaştınız"),
    ).toBeTruthy();
    expect(
      within(region).getByText(/Build planı 1 temsilci içerir\./),
    ).toBeTruthy();
    expect(
      within(region).getByRole("link", { name: /Planları gör/ }),
    ).toHaveProperty("pathname", "/app/plans");
    const createButton = within(region).getByRole("button", {
      name: /Yeni temsilci/,
    });
    expect(createButton).toHaveProperty("disabled", true);
    expect(within(region).getAllByText("—")).toHaveLength(2);
  });

  it("hides the create tile for members without create permission", () => {
    render(
      <AssistantList
        assistants={[sampleCard]}
        slots={{ limit: 3, remaining: 2, reached: false }}
        planName="Team"
        canCreate={false}
        now={now}
      />,
    );

    const region = screen.getByRole("region", { name: "Temsilcilerim" });
    expect(
      within(region).getByRole("link", { name: /Cael Digital Asistanı/ }),
    ).toBeTruthy();
    expect(
      within(region).queryByRole("button", { name: /Yeni temsilci/ }),
    ).toBeNull();
  });

  it("shows an alert when the assistant list fails to load", () => {
    render(
      <AssistantList
        assistants={null}
        slots={{ limit: null, remaining: null, reached: false }}
        planName={null}
        canCreate
        now={now}
      />,
    );

    expect(screen.getByRole("alert").textContent).toContain(
      "Temsilciler şu an yüklenemedi. Sayfayı yenileyin.",
    );
  });
});
