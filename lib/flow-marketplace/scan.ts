/**
 * Preview of the marketplace security scan. The authoritative scan runs in
 * the database (`private.scan_flow_template`) when a template version is
 * created and again at review; this mirror only lets the author see findings
 * before submitting. Rules are kept identical. Findings carry a code and a
 * count, never the matched text.
 */
export type ScanFinding = {
  code: string;
  severity: "block" | "public";
  count: number;
};

const RULES: {
  code: string;
  severity: ScanFinding["severity"];
  pattern: RegExp;
}[] = [
  {
    code: "secret_key",
    severity: "block",
    pattern:
      /(sk|pk|rk)_(live|test)_[a-z0-9]{8,}|\bsk-[a-z0-9_-]{16,}|akia[0-9a-z]{16}|\bgh[pousr]_[a-z0-9]{20,}|xox[abpr]-[a-z0-9-]{10,}|-----begin [a-z ]*private key|eyj[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\.|(password|passwd|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*\S{6,}/i,
  },
  {
    code: "script_injection",
    severity: "block",
    pattern:
      /<\s*\/?\s*(script|iframe|object|embed|svg|img|style|link|meta)\b|(javascript|vbscript)\s*:|data\s*:\s*text\/html|\bon[a-z]{3,}\s*=\s*["'`a-z]/i,
  },
  {
    code: "hidden_control",
    severity: "block",
    pattern: /[​-‏‪-‮⁦-⁩]/,
  },
  { code: "insecure_url", severity: "block", pattern: /http:\/\//i },
  {
    code: "personal_data",
    severity: "public",
    pattern:
      /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}|\+?[0-9][0-9 ().-]{8,}[0-9]|\btr[0-9]{2}[0-9 ]{20,}/i,
  },
  { code: "tenant_url", severity: "public", pattern: /https:\/\//i },
];

const NESTED_QUANTIFIER = /\([^)]*[+*}][^)]*\)\s*[+*{]/;

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const item of value) strings(item, out);
  else if (value && typeof value === "object")
    for (const item of Object.values(value)) strings(item, out);
  return out;
}

export function scanTemplateContent(content: {
  definition: unknown;
  layout?: unknown;
  meta?: unknown;
}): ScanFinding[] {
  const counts = new Map<string, number>();
  for (const text of strings(content))
    for (const rule of RULES)
      if (rule.pattern.test(text))
        counts.set(rule.code, (counts.get(rule.code) ?? 0) + 1);
  const fields = (content.definition as { fields?: unknown[] } | null)?.fields;
  for (const field of Array.isArray(fields) ? fields : []) {
    const pattern = (field as { validations?: { pattern?: unknown } })
      ?.validations?.pattern;
    if (typeof pattern === "string" && NESTED_QUANTIFIER.test(pattern))
      counts.set("unsafe_pattern", (counts.get("unsafe_pattern") ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, count]) => ({
      code,
      count,
      severity: RULES.find((rule) => rule.code === code)?.severity ?? "block",
    }));
}

/** Private templates stop on blocking findings; public ones on any finding. */
export function scanPasses(
  findings: ScanFinding[],
  visibility: "private" | "public",
) {
  return visibility === "public"
    ? findings.length === 0
    : !findings.some((finding) => finding.severity === "block");
}

export const FINDING_TEXT: Record<string, string> = {
  secret_key: "API anahtarı, erişim belirteci veya parola gibi görünüyor",
  script_injection: "Tarayıcıda çalışabilecek HTML veya betik içeriyor",
  hidden_control: "Görünmez yön veya kontrol karakterleri içeriyor",
  insecure_url: "Düz http:// bağlantısı içeriyor",
  unsafe_pattern:
    "Doğrulama deseni tarayıcıyı kilitleyebilir (iç içe niceleyici)",
  personal_data: "E-posta adresi, telefon numarası veya IBAN içeriyor",
  tenant_url: "Belirli bir web sitesine bağlantı içeriyor",
};
