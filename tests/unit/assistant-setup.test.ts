import { describe, expect, it } from "vitest";

import { assistantLines } from "@/lib/workspace/assistant-line";
import {
  embedSnippet,
  installGuides,
  isPlatformFor,
  isSetupStep,
  normalizeWebsite,
  personalityDraft,
  platformName,
} from "@/lib/workspace/assistant-setup";

describe("assistant setup wizard", () => {
  it("accepts a bare domain and only https websites", () => {
    expect(normalizeWebsite("ornek.com")).toBe("https://ornek.com/");
    expect(normalizeWebsite(" https://shop.ornek.com.tr/urunler#x ")).toBe(
      "https://shop.ornek.com.tr/urunler",
    );
    expect(normalizeWebsite("http://ornek.com")).toBeNull();
    expect(normalizeWebsite("https://user:pw@ornek.com")).toBeNull();
    expect(normalizeWebsite("localhost")).toBeNull();
    expect(normalizeWebsite("")).toBeNull();
  });

  it("asks e-commerce and hospitality for their own platforms only", () => {
    expect(isPlatformFor("ecommerce", "shopify")).toBe(true);
    expect(isPlatformFor("ecommerce", "hotelrunner")).toBe(false);
    expect(isPlatformFor("hospitality", "hotelrunner")).toBe(true);
    expect(isPlatformFor("universal", "shopify")).toBe(false);
    expect(isPlatformFor("universal", "none")).toBe(true);
    expect(platformName("ecommerce", "ikas")).toBe("ikas");
    expect(platformName("ecommerce", "none")).toBeNull();
  });

  it("starts every line with editable text that says it is an AI", () => {
    for (const line of assistantLines) {
      const draft = personalityDraft(line, "Örnek");
      expect(draft.agentName).toBe("Örnek Asistanı");
      expect(draft.welcomeMessage).toMatch(/yapay zeka asistanıyım/);
      expect(draft.welcomeMessage.length).toBeLessThanOrEqual(500);
      expect(draft.starters).toHaveLength(3);
      expect(draft.role.length).toBeLessThanOrEqual(600);
      // No prices, discounts or availability promises in starting text.
      expect(
        [draft.welcomeMessage, draft.role, ...draft.starters].join(" "),
      ).not.toMatch(/₺|\bTL\b|indirim|garanti|müsait/);
    }
    expect(personalityDraft("hospitality", "Otel").role).toMatch(
      /tahmin etmez/,
    );
  });

  it("builds the documented one-line embed", () => {
    expect(embedSnippet("https://app.cael.test", "cael_pk_abc")).toBe(
      '<script async crossorigin="anonymous" src="https://app.cael.test/widget/v1/loader.js" data-site-key="cael_pk_abc"></script>',
    );
    expect(installGuides.map((guide) => guide.key)).toContain("shopify");
    expect(isSetupStep("look")).toBe(true);
    expect(isSetupStep("deploy")).toBe(false);
  });
});
