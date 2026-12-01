import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConversionRenderer } from "@/components/conversion/ConversionRenderer";
import type { ConversionSchemaDefinition } from "@/lib/conversion-schema/types";
import {
  CONVERSION_SURFACES,
  defaultConversionTheme,
} from "@/lib/conversion-renderer/contract";

const schema: ConversionSchemaDefinition = {
  contractVersion: 1,
  title: "Contact sales",
  steps: [
    { id: "contact", title: "Contact", fieldIds: ["name", "email", "consent"] },
  ],
  fields: [
    { id: "name", type: "text", label: "Name", required: true },
    { id: "email", type: "email", label: "Email", required: true },
    {
      id: "consent",
      type: "consent",
      label: "Permission",
      required: true,
      consent: {
        purpose: "contact",
        text: "I agree to be contacted.",
        textVersion: "v1",
      },
    },
  ],
  successAction: { type: "message", message: "Thank you." },
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("P2.2 shared conversion renderer", () => {
  it.each(CONVERSION_SURFACES)(
    "submits the same payload and reports the %s surface",
    async (surface) => {
      const requests: { url: string; body: unknown }[] = [];
      // Like the real API, every field response carries the whole state.
      const stored: Record<string, Record<string, unknown>> = {};
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        requests.push({
          url: String(url),
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        if (String(url).endsWith("/fields")) {
          const body = JSON.parse(String(init?.body)) as {
            fieldId: string;
            action: string;
            value: unknown;
          };
          stored[body.fieldId] = {
            value: body.value,
            source: "visitor_form",
            confidence: 1,
            status: body.action === "confirm" ? "confirmed" : "provided",
            updatedAt: new Date().toISOString(),
          };
          return Response.json({ critical: ["email"], fields: stored });
        }
        return Response.json(
          String(url).endsWith("/sessions")
            ? { sessionId: `session-${surface}` }
            : { ok: true, surface },
          { status: String(url).endsWith("/sessions") ? 201 : 200 },
        );
      });
      const completed = vi.fn();
      window.addEventListener("cael:conversion-complete", completed, {
        once: true,
      });
      const user = userEvent.setup();
      render(
        <ConversionRenderer
          schemaId="schema-id"
          versionId="version-id"
          definition={schema}
          surface={surface}
          theme={defaultConversionTheme}
        />,
      );
      await waitFor(() =>
        expect(
          (screen.getByRole("button", { name: "Review" }) as HTMLButtonElement)
            .disabled,
        ).toBe(false),
      );
      await user.click(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByRole("alert").textContent).toContain(
        "This field is required.",
      );
      await user.type(screen.getByLabelText("Name *"), "Ada");
      await user.type(screen.getByLabelText("Email *"), "ada@example.test");
      await user.click(screen.getByLabelText(/I agree to be contacted/));
      await user.click(screen.getByRole("button", { name: "Review" }));
      // P2.3: the critical email cannot be submitted before it is confirmed.
      const submit = screen.getByRole("button", { name: "Submit" });
      expect((submit as HTMLButtonElement).disabled).toBe(true);
      await user.click(screen.getByRole("button", { name: "Confirm Email" }));
      await screen.findByText("Confirmed");
      expect((submit as HTMLButtonElement).disabled).toBe(false);
      await user.click(submit);
      await screen.findByRole("heading", { name: "Complete" });
      expect(
        requests.find((item) => item.url.endsWith("/submissions")),
      ).toEqual({
        url: "/api/conversions/v1/submissions",
        body: {
          sessionId: `session-${surface}`,
          answers: {
            name: "Ada",
            email: "ada@example.test",
            consent: true,
          },
        },
      });
      expect(completed).toHaveBeenCalledOnce();
      expect((completed.mock.calls[0]?.[0] as CustomEvent).detail.surface).toBe(
        surface,
      );
    },
  );
});
