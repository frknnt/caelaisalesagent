export const onboardingSteps = [
  "site",
  "knowledge",
  "agent",
  "schema",
  "result",
  "route",
  "test",
  "publish",
] as const;
export type OnboardingStep = (typeof onboardingSteps)[number];
export type OnboardingStatus = Record<OnboardingStep, boolean>;

export const stepLabels: Record<OnboardingStep, string> = {
  site: "Site ve kurulum anahtarı",
  knowledge: "Onaylı bilgi",
  agent: "AI temsilcisi taslağı",
  schema: "Müşteri formu",
  result: "Anlık sonuç",
  route: "Yönlendirme ve devir",
  test: "Önizleme testi",
  publish: "Yayınlama",
};

/** Reads the onboarding_status RPC payload; anything unexpected is "not done". */
export function parseOnboardingStatus(value: unknown): OnboardingStatus {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return Object.fromEntries(
    onboardingSteps.map((step) => [step, record[step] === true]),
  ) as OnboardingStatus;
}

/** First step that is not complete; the wizard never offers a later one. */
export function currentStep(status: OnboardingStatus): OnboardingStep {
  return onboardingSteps.find((step) => !status[step]) ?? "publish";
}

/**
 * A step may be worked on only when every earlier step is complete. Done
 * steps stay editable (re-saving the agent invalidates the preview, which
 * the status then shows again as missing).
 */
export function canWorkOn(status: OnboardingStatus, step: OnboardingStep) {
  const index = onboardingSteps.indexOf(step);
  return onboardingSteps.slice(0, index).every((earlier) => status[earlier]);
}

export function completedCount(status: OnboardingStatus) {
  return onboardingSteps.filter((step) => status[step]).length;
}

/** Maps the publish RPC's missing-step detail to a user-facing message. */
export function missingStepMessage(detail: string | undefined) {
  return detail && detail in stepLabels
    ? `Yayınlamadan önce "${stepLabels[detail as OnboardingStep]}" adımını tamamlayın.`
    : "Yayınlamadan önce tüm adımları tamamlayın.";
}

const hostname =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeHostname(value: string) {
  const host = value.trim().toLowerCase().replace(/\.$/, "");
  return hostname.test(host) || host === "localhost" ? host : null;
}

export function validHandoffUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}
