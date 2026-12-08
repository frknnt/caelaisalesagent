type Env = Readonly<Record<string, string | undefined>>;

export type DeploymentEnvironment = "local" | "staging" | "production";

export interface OperationsConfig {
  environment: DeploymentEnvironment;
  appOrigin: string;
  supabaseOrigin: string;
  projectRef: string;
  statusPageUrl: string;
  alertWebhookConfigured: boolean;
}

export type OperationsConfigResult =
  | { ok: true; value: OperationsConfig }
  | {
      ok: false;
      code: "OPERATIONS_CONFIG_INVALID";
      fields: readonly string[];
    };

const REF = /^[a-z0-9]{8,40}$/;

function httpsOrigin(raw: string | undefined, allowLoopback: boolean) {
  try {
    const url = new URL(raw?.trim() ?? "");
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(allowLoopback && loopback)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Production and staging must be independently named projects. This parser
 * never returns secret values and fails closed when an environment can point
 * at the other environment's database.
 */
export function readOperationsConfig(env: Env): OperationsConfigResult {
  const environment = env.CAEL_DEPLOYMENT_ENV?.trim() as
    DeploymentEnvironment | undefined;
  const fields: string[] = [];
  if (!environment || !["local", "staging", "production"].includes(environment))
    fields.push("CAEL_DEPLOYMENT_ENV");

  const allowLoopback = environment === "local";
  const appOrigin = httpsOrigin(env.APP_BASE_URL, allowLoopback);
  const supabaseOrigin = httpsOrigin(
    env.NEXT_PUBLIC_SUPABASE_URL,
    allowLoopback,
  );
  const statusPageUrl = httpsOrigin(env.CAEL_STATUS_PAGE_URL, false);
  if (!appOrigin) fields.push("APP_BASE_URL");
  if (!supabaseOrigin) fields.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!statusPageUrl) fields.push("CAEL_STATUS_PAGE_URL");

  const projectRef = env.CAEL_SUPABASE_PROJECT_REF?.trim() ?? "";
  const stagingRef = env.CAEL_STAGING_PROJECT_REF?.trim() ?? "";
  const productionRef = env.CAEL_PRODUCTION_PROJECT_REF?.trim() ?? "";
  if (!REF.test(projectRef)) fields.push("CAEL_SUPABASE_PROJECT_REF");
  if (!REF.test(stagingRef)) fields.push("CAEL_STAGING_PROJECT_REF");
  if (!REF.test(productionRef)) fields.push("CAEL_PRODUCTION_PROJECT_REF");
  if (stagingRef && productionRef && stagingRef === productionRef)
    fields.push("CAEL_STAGING_PROJECT_REF", "CAEL_PRODUCTION_PROJECT_REF");
  if (environment === "staging" && projectRef !== stagingRef)
    fields.push("CAEL_SUPABASE_PROJECT_REF");
  if (environment === "production" && projectRef !== productionRef)
    fields.push("CAEL_SUPABASE_PROJECT_REF");

  if (environment !== "local" && !env.CAEL_ALERT_WEBHOOK_URL?.trim())
    fields.push("CAEL_ALERT_WEBHOOK_URL");

  if (fields.length > 0)
    return {
      ok: false,
      code: "OPERATIONS_CONFIG_INVALID",
      fields: [...new Set(fields)].sort(),
    };

  return {
    ok: true,
    value: {
      environment: environment!,
      appOrigin: appOrigin!,
      supabaseOrigin: supabaseOrigin!,
      projectRef,
      statusPageUrl: statusPageUrl!,
      alertWebhookConfigured: Boolean(env.CAEL_ALERT_WEBHOOK_URL?.trim()),
    },
  };
}
