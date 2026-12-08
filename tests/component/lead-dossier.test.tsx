import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LeadDossier } from "@/app/app/inbox/_components/LeadDossier";
import type { StoredQualification } from "@/lib/qualification/repository";

vi.mock("@/app/app/inbox/actions", () => ({
  selectLeadRoute: vi.fn(),
  retryConnectorJob: vi.fn(),
  bookLeadAppointment: vi.fn(),
}));

const qualification: StoredQualification = {
  id: "a0000000-0000-4000-8000-000000000001",
  rubricKey: "cael-default",
  rubricVersion: 1,
  score: 30,
  band: "developing",
  reasonCodes: ["QUAL_NEED_CAPTURED", "QUAL_BUDGET_MISSING"],
  evidence: [
    {
      criterion: "need",
      field: "intent",
      source: "lead_context",
      value: "Replace manual quoting",
    },
  ],
  dossier: {
    need: "Replace manual quoting",
    budget: null,
    timeline: null,
    authority: null,
    objections: [],
    source: "pricing-page",
    consent: { marketing: false, purposes: [], receipts: [] },
  },
  recommendedRoute: "self_service",
  allowedRoutes: ["self_service"],
  narrativeSummary: "Budget approved according to the model.",
  createdAt: "2026-12-02T10:00:00.000Z",
  selectedRoute: null,
};

describe("LeadDossier", () => {
  it("separates evidence, missing fields and AI summary on one screen", () => {
    render(<LeadDossier qualification={qualification} />);
    expect(
      screen.getByRole("heading", { name: "En iyi sonraki aksiyon" }),
    ).toBeTruthy();
    expect(screen.getAllByText("Yakalanmadı")).toHaveLength(4);
    expect(screen.getByText("QUAL_BUDGET_MISSING")).toBeTruthy();
    expect(screen.getByText("AI özeti — yalnızca bağlam")).toBeTruthy();
    expect(screen.getByText("Bu metin puanlama kanıtı değildir.")).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: "Önerilen · Self servis gönder",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it("announces a previously recorded idempotent route", () => {
    render(
      <LeadDossier
        qualification={{ ...qualification, selectedRoute: "self_service" }}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "Kaydedilen yönlendirme: Self servis gönder",
    );
  });

  it("shows a failed connector with an accessible manual retry", () => {
    render(
      <LeadDossier
        qualification={{ ...qualification, selectedRoute: "self_service" }}
        conversationId="a0000000-0000-4000-8000-000000000099"
        integration={{
          jobs: [
            {
              id: "a0000000-0000-4000-8000-000000000098",
              connectorName: "Pilot CRM",
              connectorKind: "generic_crm",
              operation: "crm_upsert",
              status: "dead_letter",
              attemptCount: 5,
              maxAttempts: 5,
              lastErrorCode: "MAPPING_FAILED",
              externalId: null,
            },
          ],
          externalIds: [],
          appointment: null,
          calendar: null,
        }}
      />,
    );
    expect(screen.getByText("Pilot CRM")).toBeTruthy();
    expect(screen.getByText("Hata: MAPPING_FAILED")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Teslimatı yeniden dene" }),
    ).toBeTruthy();
  });
});
