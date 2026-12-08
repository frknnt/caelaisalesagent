import { readRuntimeConfig } from "@/lib/env";

export const siteConfig = {
  name: "Cael AI Sales Agent",
  shortName: "Cael",
  description:
    "Lead’lerle konuşan, niyeti nitelendiren, soruları yanıtlayan, takip eden, toplantı ayarlayan ve fırsatları her müşteri kanalında ilerleten yapay zekâ satış ajanları.",
} as const;

/** Public origin for metadata. Builds never need a production env value. */
export function getSiteOrigin() {
  const runtime = readRuntimeConfig(process.env, process.env.NODE_ENV);
  return runtime.ok ? runtime.value.appBaseUrl : "http://localhost:3000";
}
