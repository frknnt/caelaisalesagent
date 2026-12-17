/**
 * Shown to the customer while Cael staff have not assigned a plan yet
 * (subscription status "pending"). Setup and preview work; the agent does not
 * answer live on the site and visitor messages go to the inbox.
 */
export const PENDING_PLAN_NOTICE =
  "Planınız Cael ekibi tarafından atanmayı bekliyor. Bu sürede kurulumu yapıp önizlemede deneyebilirsiniz; temsilci sitenizde canlı yanıt vermez, ziyaretçi mesajları gelen kutunuza düşer.";

/** Plans Cael uses internally; a customer never sees or asks for them. */
export const INTERNAL_PLAN_IDS: ReadonlySet<string> = new Set([
  "manual_default",
]);

/**
 * The plan name a customer reads. A pending account has no plan yet, and an
 * internal plan (the manual invoice default) is never shown by its name.
 */
export function customerPlanName(
  planId: string,
  name: string | null,
  status?: string,
): string {
  if (status === "pending") return "Plan bekliyor";
  if (INTERNAL_PLAN_IDS.has(planId)) return "Özel plan";
  return name ?? "Plan";
}
