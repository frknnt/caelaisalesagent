import { describe, expect, it } from "vitest";

import {
  formatKurus,
  formatPlanPrice,
  fromDisplayQuantity,
  kurusToInput,
  limitValue,
  normalizeCatalog,
  parseLira,
  publishedPlans,
  quantityLabel,
} from "@/lib/billing/catalog";
import {
  parseAddon,
  parseAddonCap,
  parsePlan,
  parsePlanLimits,
  parsePrice,
} from "@/lib/platform/validation";

const reason = {
  reasonCode: "POLICY_REVIEW",
  justification: "Fiyat listesi güncellendi",
};
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({ ...reason, ...fields }))
    data.set(key, value);
  return data;
};

describe("parseLira", () => {
  it.each([
    ["1500", 150000],
    ["1.500", 150000],
    ["1.500,50", 150050],
    ["1500,5", 150050],
    ["1500.25", 150025],
    ["0", 0],
    ["12.345.678", 1234567800],
    [" 2.000 ₺ ", 200000],
    ["750 TL", 75000],
  ])("reads %s as %i kuruş", (input, expected) => {
    expect(parseLira(input)).toBe(expected);
  });

  it.each(["", "-5", "abc", "1,2,3", "1.5000", "10,999", "1e5"])(
    "refuses %s",
    (input) => {
      expect(parseLira(input)).toBeNull();
    },
  );

  it("round-trips through the panel input format", () => {
    for (const kurus of [0, 100, 150050, 99, 123456789])
      expect(parseLira(kurusToInput(kurus))).toBe(kurus);
    expect(kurusToInput(null)).toBe("");
  });
});

describe("price display", () => {
  it("shows VAT-excluded prices and free plans", () => {
    expect(formatPlanPrice(0)).toBe("Ücretsiz");
    expect(formatPlanPrice(150000)).toMatch(
      /^1\.500\s?₺ \+ KDV$|^₺1\.500 \+ KDV$/,
    );
    expect(formatKurus(150050)).toMatch(/1\.500,5/);
  });

  it("labels quantities in the units people use", () => {
    expect(quantityLabel("storage", 1073741824)).toBe("1 GB depolama");
    expect(quantityLabel("message", 1000)).toBe("1.000 mesaj");
    expect(fromDisplayQuantity("storage", 2)).toBe(2147483648);
    expect(fromDisplayQuantity("seat", 2)).toBe(2);
  });

  it("treats a missing or null hard limit as unlimited", () => {
    expect(limitValue(undefined)).toBe("Sınırsız");
    expect(
      limitValue({ soft_limit: 1, hard_limit: null, grace_amount: 0 }),
    ).toBe("Sınırsız");
    expect(
      limitValue({ soft_limit: 1, hard_limit: 5000, grace_amount: 0 }),
    ).toBe("5.000");
  });
});

describe("normalizeCatalog", () => {
  it("keeps valid entries and drops malformed ones", () => {
    const catalog = normalizeCatalog({
      plans: [
        {
          id: "team",
          name: "Team",
          monthly_kurus: 150000,
          annual_kurus: null,
          features: ["A", 3],
          recommended: true,
          limits: {},
        },
        { id: "broken" },
      ],
      addons: [
        {
          key: "seat",
          title: "Ek kullanıcı",
          metric: "seat",
          quantity: 1,
          price_kurus: 50000,
        },
        { key: "bad", metric: "llm_cost_micros", quantity: 1, price_kurus: 1 },
      ],
    });
    expect(catalog.plans).toHaveLength(1);
    expect(catalog.plans[0]).toMatchObject({
      id: "team",
      monthlyKurus: 150000,
      annualKurus: null,
      features: ["A"],
      recommended: true,
    });
    expect(catalog.addons.map((addon) => addon.key)).toEqual(["seat"]);
    expect(normalizeCatalog(null)).toEqual({ plans: [], addons: [] });
    expect(publishedPlans(normalizeCatalog(null))).toBeNull();
    expect(publishedPlans(catalog)).toBe(catalog);
  });
});

describe("plan and add-on forms", () => {
  it("parses a plan with one feature per line", () => {
    const parsed = parsePlan(
      form({
        planId: "Team",
        name: "Team",
        features: "Gelen kutusu\n\n CRM \n",
        visibility: "public",
        recommended: "on",
        trialDays: "14",
      }),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok)
      expect(parsed.value).toMatchObject({
        planId: "team",
        features: ["Gelen kutusu", "CRM"],
        recommended: true,
        trialDays: 14,
        sortOrder: 100,
        active: true,
      });
  });

  it("refuses bad plan input", () => {
    const parsed = parsePlan(
      form({
        planId: "1x",
        name: "T",
        visibility: "everyone",
        trialDays: "120",
        features: Array.from({ length: 13 }, (_, i) => `f${i}`).join("\n"),
      }),
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok)
      expect(Object.keys(parsed.errors).sort()).toEqual([
        "features",
        "name",
        "planId",
        "trialDays",
        "visibility",
      ]);
  });

  it("parses a price; an empty yearly price turns the yearly option off", () => {
    const parsed = parsePrice(
      form({ planId: "team", monthly: "1.500", annual: "" }),
    );
    expect(parsed.ok && parsed.value).toMatchObject({
      monthlyKurus: 150000,
      annualKurus: null,
    });
    expect(parsePrice(form({ planId: "team", monthly: "-1" })).ok).toBe(false);
    expect(
      parsePrice(form({ planId: "team", monthly: "100", annual: "x" })).ok,
    ).toBe(false);
  });

  it("parses limits with storage in GB and empty as unlimited", () => {
    const parsed = parsePlanLimits(
      form({
        planId: "team",
        hard_seat: "5",
        soft_seat: "4",
        hard_storage: "2",
      }),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.limits.seat).toEqual({
        soft_limit: 4,
        hard_limit: 5,
        grace_amount: 0,
      });
      expect(parsed.value.limits.storage?.hard_limit).toBe(2147483648);
      expect(parsed.value.limits.message).toEqual({
        soft_limit: null,
        hard_limit: null,
        grace_amount: 0,
      });
    }
    expect(
      parsePlanLimits(form({ planId: "team", soft_seat: "6", hard_seat: "5" }))
        .ok,
    ).toBe(false);
  });

  it("parses add-ons and the monthly cap", () => {
    const parsed = parseAddon(
      form({
        key: "storage",
        title: "Ek alan",
        metric: "storage",
        quantity: "1",
        price: "250",
        active: "on",
      }),
    );
    expect(parsed.ok && parsed.value).toMatchObject({
      quantity: 1073741824,
      priceKurus: 25000,
      active: true,
    });
    expect(
      parseAddon(
        form({
          key: "x",
          title: "A",
          metric: "llm_cost_micros",
          quantity: "0",
          price: "",
        }),
      ).ok,
    ).toBe(false);
    expect(parseAddonCap(form({ cap: "3" })).ok).toBe(true);
    expect(parseAddonCap(form({ cap: "101" })).ok).toBe(false);
    expect(parseAddonCap(form({ cap: "" })).ok).toBe(false);
  });

  it("requires a justification on every write", () => {
    const data = new FormData();
    data.set("cap", "3");
    expect(parseAddonCap(data).ok).toBe(false);
  });
});
