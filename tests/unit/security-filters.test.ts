import { describe, expect, it } from "vitest";

import {
  countLinks,
  foldText,
  ipMatches,
  isSpam,
  matchesBlockedTopic,
  messageVerdict,
  offTopicReply,
  parseFilterForm,
  parseNetwork,
  readClientAddress,
  readClientCountry,
  visitorBlockReason,
  type SiteSecurityFilters,
} from "@/lib/widget/security-filters";

const base: SiteSecurityFilters = {
  blockedIps: [],
  blockedCountries: [],
  spamFilterEnabled: true,
  spamMaxLinks: 2,
  spamMaxChars: 600,
  blockedTopics: [],
};

describe("IP and CIDR matching", () => {
  it("matches a single IPv4 address and nothing next to it", () => {
    expect(ipMatches("203.0.113.7", ["203.0.113.7"])).toBe(true);
    expect(ipMatches("203.0.113.8", ["203.0.113.7"])).toBe(false);
  });

  it("matches IPv4 networks by prefix", () => {
    expect(ipMatches("198.51.100.200", ["198.51.100.0/24"])).toBe(true);
    expect(ipMatches("198.51.101.1", ["198.51.100.0/24"])).toBe(false);
    expect(ipMatches("10.200.3.4", ["10.0.0.0/8"])).toBe(true);
    expect(ipMatches("1.2.3.4", ["0.0.0.0/0"])).toBe(true);
  });

  it("matches IPv6, including compressed forms and IPv4-mapped addresses", () => {
    expect(ipMatches("2001:db8::1", ["2001:db8::/32"])).toBe(true);
    expect(ipMatches("2001:db9::1", ["2001:db8::/32"])).toBe(false);
    expect(
      ipMatches("2001:0db8:0000:0000:0000:0000:0000:0001", ["2001:db8::1"]),
    ).toBe(true);
    expect(ipMatches("::ffff:203.0.113.7", ["203.0.113.0/24"])).toBe(true);
  });

  it("never lets an IPv4 rule match an unrelated IPv6 address", () => {
    expect(ipMatches("::cb00:7107", ["203.0.113.7"])).toBe(false);
  });

  it("ignores unreadable addresses and rules", () => {
    expect(ipMatches("not-an-ip", ["0.0.0.0/0"])).toBe(false);
    expect(ipMatches("203.0.113.7", ["203.0.113.0/33", "x"])).toBe(false);
    expect(parseNetwork("1.2.3.4/24/1")).toBeNull();
    expect(parseNetwork("2001:db8::/129")).toBeNull();
  });

  it("reads the address the nearest proxy added and a valid country", () => {
    const headers = new Headers({
      "x-real-ip": "1.1.1.1, 203.0.113.7",
      "x-vercel-ip-country": "tr",
    });
    expect(readClientAddress(headers, "x-real-ip")).toBe("203.0.113.7");
    expect(readClientAddress(headers, null)).toBeNull();
    expect(readClientCountry(headers, "x-vercel-ip-country")).toBe("TR");
    expect(readClientCountry(headers, null)).toBeNull();
    expect(readClientCountry(new Headers({ c: "XX1" }), "c")).toBeNull();
  });

  it("blocks by address first, then by country; no filters block nothing", () => {
    const filters = {
      ...base,
      blockedIps: ["203.0.113.0/24"],
      blockedCountries: ["RU"],
    };
    expect(
      visitorBlockReason(filters, { address: "203.0.113.9", country: "TR" }),
    ).toBe("ip_blocked");
    expect(
      visitorBlockReason(filters, { address: "8.8.8.8", country: "RU" }),
    ).toBe("country_blocked");
    expect(
      visitorBlockReason(filters, { address: "8.8.8.8", country: null }),
    ).toBeNull();
    expect(
      visitorBlockReason(null, { address: "203.0.113.9", country: "RU" }),
    ).toBeNull();
  });
});

describe("spam rules", () => {
  it("counts links with and without a scheme", () => {
    expect(
      countLinks("bak https://a.example ve www.b.example ile c.com/x"),
    ).toBe(3);
    expect(countLinks("Kargo ne zaman gelir?")).toBe(0);
  });

  it("stops link floods, overlong messages and repeated runs", () => {
    expect(isSpam("https://a.ru https://b.ru https://c.ru", base)).toBe(true);
    expect(isSpam("https://a.ru https://b.ru", base)).toBe(false);
    expect(isSpam("a".repeat(601), base)).toBe(true);
    expect(isSpam(`Merhaba ${"!".repeat(20)}`, base)).toBe(true);
    expect(isSpam(`Merhaba ${"!".repeat(19)}`, base)).toBe(false);
  });

  it("does nothing while the spam filter is off", () => {
    expect(isSpam("a".repeat(900), { ...base, spamFilterEnabled: false })).toBe(
      false,
    );
  });
});

describe("off-topic keywords", () => {
  it("folds Turkish case: İ/i and I/ı are the same letter", () => {
    expect(foldText("İADE")).toBe("iade");
    expect(foldText("IŞIK")).toBe("isik");
    expect(foldText("ışık")).toBe("isik");
    expect(foldText("Çiğ Şöğüt")).toBe("cig sogut");
  });

  it("matches the topic in any case and with a suffix, not inside a word", () => {
    const topics = ["Bahis", "kripto para"];
    expect(matchesBlockedTopic("BAHİS siteniz var mı?", topics)).toBe(true);
    expect(matchesBlockedTopic("bahisler nasıl?", topics)).toBe(true);
    expect(matchesBlockedTopic("KRİPTO PARA ile ödeme", topics)).toBe(true);
    expect(matchesBlockedTopic("kripto  para!", topics)).toBe(true);
    expect(matchesBlockedTopic("sağlam bahisçi değilim", ["hisçi"])).toBe(
      false,
    );
    expect(matchesBlockedTopic("Kargo ne zaman gelir?", topics)).toBe(false);
  });

  it("matches a dotted I topic against plain text the visitor typed", () => {
    expect(matchesBlockedTopic("istanbul şubesi", ["İSTANBUL"])).toBe(true);
    expect(matchesBlockedTopic("ISIK tasarımı", ["ışık"])).toBe(true);
  });

  it("puts spam before off-topic and passes a normal question", () => {
    const filters = { ...base, blockedTopics: ["bahis"] };
    expect(messageVerdict(`bahis ${"x".repeat(700)}`, filters)).toEqual({
      ok: false,
      reason: "spam",
    });
    expect(messageVerdict("bahis oynuyor musunuz", filters)).toEqual({
      ok: false,
      reason: "off_topic",
    });
    expect(messageVerdict("Kargo ne zaman gelir?", filters)).toEqual({
      ok: true,
    });
    expect(messageVerdict("bahis", null)).toEqual({ ok: true });
  });

  it("answers in the site's language", () => {
    expect(offTopicReply("tr-TR")).toMatch(/temsilci/);
    expect(offTopicReply("en-US")).toMatch(/team/);
  });
});

describe("settings form", () => {
  const form = {
    ips: "203.0.113.7\n198.51.100.0/24\n203.0.113.7",
    countries: "ru, kp",
    topics: "bahis\n kripto   para ",
    spamEnabled: true,
    maxLinks: "2",
    maxChars: "600",
  };

  it("normalises lists and drops duplicates", () => {
    expect(parseFilterForm(form)).toEqual({
      ok: true,
      value: {
        blockedIps: ["203.0.113.7", "198.51.100.0/24"],
        blockedCountries: ["RU", "KP"],
        blockedTopics: ["bahis", "kripto para"],
        spamFilterEnabled: true,
        spamMaxLinks: 2,
        spamMaxChars: 600,
      },
    });
  });

  it("names the field that is wrong", () => {
    expect(parseFilterForm({ ...form, ips: "300.1.1.1" })).toEqual({
      ok: false,
      field: "ips",
    });
    expect(parseFilterForm({ ...form, countries: "TUR" })).toEqual({
      ok: false,
      field: "countries",
    });
    expect(parseFilterForm({ ...form, topics: "a" })).toEqual({
      ok: false,
      field: "topics",
    });
    expect(parseFilterForm({ ...form, maxChars: "20" })).toEqual({
      ok: false,
      field: "spam",
    });
    expect(parseFilterForm({ ...form, maxLinks: "1.5" })).toEqual({
      ok: false,
      field: "spam",
    });
  });
});
