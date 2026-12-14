// Operator tool: grant or revoke Cael management panel staff.
//
//   node --env-file=.env.local scripts/platform-staff.mjs grant <email> <role> "<justification>"
//   node --env-file=.env.local scripts/platform-staff.mjs revoke <email> "<justification>"
//
// Roles: platform_admin, platform_support, platform_billing.
// Uses the service-role key, so it runs only on an operator machine; the
// panel itself can never add staff. The user must already have an account.
import process from "node:process";

import { createClient } from "@supabase/supabase-js";

const roles = new Set([
  "platform_admin",
  "platform_support",
  "platform_billing",
]);
const [command, email, ...rest] = process.argv.slice(2);

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const secret = process.env.SUPABASE_SECRET_KEY?.trim();
if (!url || !secret)
  fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required.");
if (!["grant", "revoke"].includes(command) || !email)
  fail(
    "Usage: platform-staff.mjs grant <email> <role> <justification> | revoke <email> <justification>",
  );

const role = command === "grant" ? rest[0] : null;
const justification = (command === "grant" ? rest[1] : rest[0])?.trim() ?? "";
if (command === "grant" && !roles.has(role))
  fail(`Role must be one of: ${[...roles].join(", ")}`);
if (justification.length < 10)
  fail("Write a justification of at least 10 characters.");

const client = createClient(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserId(address) {
  const wanted = address.trim().toLowerCase();
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) fail(`Could not list users: ${error.message}`);
    const match = data.users.find(
      (user) => user.email?.toLowerCase() === wanted,
    );
    if (match) return match.id;
    if (data.users.length < 200) break;
  }
  return null;
}

const userId = await findUserId(email);
if (!userId) fail("No account with that e-mail. The person signs up first.");

const { error } =
  command === "grant"
    ? await client.rpc("platform_grant_staff", {
        p_user_id: userId,
        p_role: role,
        p_justification: justification,
      })
    : await client.rpc("platform_revoke_staff", {
        p_user_id: userId,
        p_justification: justification,
      });
if (error) fail(`Failed: ${error.message}`);
process.stdout.write(
  command === "grant" ? `Granted ${role}.\n` : "Revoked platform access.\n",
);
