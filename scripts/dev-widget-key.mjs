// Local stack only: lets the marketing site run the real widget on
// http://cael.localhost:3000. Verifies that host for seed tenant A's site,
// makes a production site key as its owner and prints the env line to add.
//
//   node scripts/dev-widget-key.mjs
//
// The widget E2E fixtures revoke tenant A's keys; run this again afterwards.
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const host = new URL(url).hostname;
if (host !== "127.0.0.1" && host !== "localhost") {
  throw new Error("Only the local Supabase stack can be used here.");
}

const tenantA = "a0000000-0000-4000-8000-000000000001";
const siteA = "a0000000-0000-4000-8000-000000000101";
const hostname = "cael.localhost";

const admin = createClient(url, process.env.SUPABASE_SECRET_KEY ?? "", {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: existing, error: readError } = await admin
  .from("domains")
  .select("id")
  .eq("hostname", hostname)
  .eq("site_id", siteA)
  .not("verification_method", "is", null)
  .maybeSingle();
if (readError) throw readError;
if (!existing) {
  const { error } = await admin.from("domains").insert({
    organization_id: tenantA,
    site_id: siteA,
    hostname,
    allow_subdomains: false,
    verified_at: new Date().toISOString(),
    verification_method: "operator",
  });
  if (error) throw error;
}

const owner = createClient(
  url,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const { error: signInError } = await owner.auth.signInWithPassword({
  email: "owner-a@example.test",
  password: "CaelTest!2026",
});
if (signInError) throw signInError;
const { data: key, error: keyError } = await owner.rpc("create_site_key", {
  p_site_id: siteA,
  p_environment: "production",
});
if (keyError) throw keyError;
await owner.auth.signOut({ scope: "local" });

console.log(`CAEL_WIDGET_SITE_KEY=${key.public_key}`);
console.log(`Open http://${hostname}:3000 to see the widget.`);
