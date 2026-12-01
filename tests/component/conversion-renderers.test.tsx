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
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        requests.push({
          url: String(url),
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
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
          (screen.getByRole("button", { name: "Submit" }) as HTMLButtonElement)
            .disabled,
        ).toBe(false),
      );
      await user.click(screen.getByRole("button", { name: "Submit" }));
      expect(screen.getByRole("alert").textContent).toContain(
        "This field is required.",
      );
      await user.type(screen.getByLabelText("Name *"), "Ada");
      await user.type(screen.getByLabelText("Email *"), "ada@example.test");
      await user.click(screen.getByLabelText(/I agree to be contacted/));
      await user.click(screen.getByRole("button", { name: "Submit" }));
      await screen.findByRole("heading", { name: "Complete" });
      expect(requests[1]).toEqual({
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
