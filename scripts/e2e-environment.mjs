import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

// npm scripts run at the repository root. Playwright loads this file as
// CommonJS, where import.meta is not available.
export const root = process.cwd();

export const e2eServers = {
  harness: { port: 3210, distDir: ".next-e2e" },
  standard: { port: 3211, distDir: ".next-e2e-standard" },
};

/** Customer websites of the widget tests, on their own origins. */
export const hostPort = 3212;
export const hostUrl = (name) => `http://${name}.localhost:${hostPort}`;

/** Signs widget tokens of the local test servers only. Never deployed. */
export const widgetTestSecrets = `e2e:${createHash("sha256")
  .update("cael widget tokens, local end-to-end tests")
  .digest("base64url")}`;
export const widgetTestIpHeader = "x-real-ip";
export const knowledgeWorkerTestToken = createHash("sha256")
  .update("cael knowledge worker, local end-to-end tests")
  .digest("base64url");
export const connectorWorkerTestToken = createHash("sha256")
  .update("cael connector worker, local end-to-end tests")
  .digest("base64url");
export const crmWebhookConnectorId = "f5100000-0000-4000-8000-000000000501";
export const crmWebhookTestSecret = createHash("sha256")
  .update("cael crm inbound webhook, local end-to-end tests")
  .digest("base64url");
export const crmSyncWorkerTestToken = createHash("sha256")
  .update("cael crm pull worker, local end-to-end tests")
  .digest("base64url");

export const retentionWorkerTestToken = createHash("sha256")
  .update("cael retention worker, local end-to-end tests")
  .digest("base64url");

export const serverUrl = (name) => `http://127.0.0.1:${e2eServers[name].port}`;

/** URL and keys of a running local stack. Refuses anything that is not local. */
export function readLocalSupabase() {
  const workdir = process.env.E2E_SUPABASE_WORKDIR;
  const result = spawnSync(
    process.execPath,
    [
      resolve(root, "node_modules/supabase/dist/supabase.js"),
      "status",
      "--output",
      "env",
      ...(workdir ? ["--workdir", workdir] : []),
    ],
    {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, DO_NOT_TRACK: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const values = Object.fromEntries(
    [...(result.stdout ?? "").matchAll(/^([A-Z0-9_]+)="?([^"\r\n]*)"?$/gm)].map(
      ([, key, value]) => [key, value],
    ),
  );
  const { API_URL, PUBLISHABLE_KEY, SECRET_KEY } = values;
  if (result.status !== 0 || !API_URL || !PUBLISHABLE_KEY || !SECRET_KEY) {
    throw new Error(
      "Local Supabase is not running. Start Docker, then run `npm run db:start`.",
    );
  }
  if (!["127.0.0.1", "localhost"].includes(new URL(API_URL).hostname)) {
    throw new Error("E2E tests run against a local Supabase stack only.");
  }
  return {
    NEXT_PUBLIC_SUPABASE_URL: API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: SECRET_KEY,
  };
}

/** Environment of one build and of the server that runs it. */
export function serverEnvironment(name, supabase) {
  const training = name === "harness" && process.env.E2E_INGESTION;
  if (training && !["tei", "missing"].includes(training))
    throw new Error("E2E_INGESTION must be tei or missing");
  return {
    ...process.env,
    ...supabase,
    APP_BASE_URL: serverUrl(name),
    CAEL_DEPLOYMENT_ENV: "local",
    CAEL_SUPABASE_PROJECT_REF: "localproject",
    CAEL_STAGING_PROJECT_REF: "stagingproject",
    CAEL_PRODUCTION_PROJECT_REF: "productionproject",
    CAEL_STATUS_PAGE_URL: "https://status.example.invalid",
    CAEL_NEXT_DIST_DIR: e2eServers[name].distDir,
    LEAD_INTAKE_WEBHOOK_URL: "",
    NEXT_TELEMETRY_DISABLED: "1",
    WIDGET_CLIENT_IP_HEADER: widgetTestIpHeader,
    WIDGET_TOKEN_SECRETS: widgetTestSecrets,
    INGESTION_WORKER_TOKEN: knowledgeWorkerTestToken,
    INGESTION_SCHEDULER: training ? "on" : "off",
    // No real hook or ambient cloud credentials in the ordinary E2E suite.
    EMBEDDING_PROVIDER_FORMAT: training ? "tei" : "",
    EMBEDDING_PROVIDER_URL:
      training === "tei" ? "http://127.0.0.1:58380/embed" : "",
    EMBEDDING_MODEL:
      training === "tei"
        ? "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
        : "",
    ...(training === "tei" ? {} : { EMBEDDING_PROVIDER_TOKEN: "" }),
    CRON_SECRET: "",
    INGESTION_MALWARE_SCANNER_URL: "",
    INGESTION_MALWARE_SCANNER_TOKEN: "",
    CONNECTOR_WORKER_TOKEN: connectorWorkerTestToken,
    CRM_SYNC_WORKER_TOKEN: crmSyncWorkerTestToken,
    CRM_WEBHOOK_SECRETS: JSON.stringify({
      [crmWebhookConnectorId]: crmWebhookTestSecret,
    }),
    RETENTION_WORKER_TOKEN: retentionWorkerTestToken,
    // The demo adapter: no network, no cost, answers only from sources.
    LLM_PROVIDER: "demo",
    LLM_MODEL: "demo-extractive-1",
    LLM_PRICING_VERSION: "demo-free",
    LLM_PRICE_INPUT_MICROS_PER_MILLION: "0",
    LLM_PRICE_OUTPUT_MICROS_PER_MILLION: "0",
    LLM_PRICE_CACHED_INPUT_MICROS_PER_MILLION: "0",
    LLM_DAILY_BUDGET_MICROS: "0",
    LLM_EMERGENCY_STOP: "off",
  };
}
