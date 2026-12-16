/**
 * Where a training form lands after its server action: the tab and the site it
 * came from. The site is only a candidate here; the action keeps it after it
 * has checked that the site belongs to the caller's organization.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type KnowledgeReturn = { tab: string | null; site: string | null };

/** The site a form names: the page's site, else the add form's target site. */
export function siteCandidate(formData: FormData): string | null {
  for (const key of ["site", "siteId"]) {
    const value = String(formData.get(key) ?? "");
    if (UUID.test(value)) return value.toLowerCase();
  }
  return null;
}

export function knowledgeReturnUrl(to: KnowledgeReturn, query: string) {
  const params = new URLSearchParams();
  if (to.site) params.set("site", to.site);
  if (to.tab) params.set("tab", to.tab);
  const head = params.toString();
  return `/app/knowledge?${[head, query].filter(Boolean).join("&")}`;
}
