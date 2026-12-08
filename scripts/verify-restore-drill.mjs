import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const sourceUrl = process.env.CAEL_RESTORE_SOURCE_DATABASE_URL?.trim();
const targetUrl = process.env.CAEL_RESTORE_TARGET_DATABASE_URL?.trim();
if (!sourceUrl || !targetUrl) throw new Error("RESTORE_DATABASE_URL_MISSING");
if (process.env.CAEL_RESTORE_TARGET_CONFIRMATION !== "isolated restore drill")
  throw new Error("RESTORE_TARGET_CONFIRMATION_REQUIRED");

const source = new URL(sourceUrl);
const target = new URL(targetUrl);
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
if (!loopback.has(target.hostname)) throw new Error("TARGET_MUST_BE_LOOPBACK");
if (source.href === target.href || source.port === target.port)
  throw new Error("SOURCE_AND_TARGET_MUST_DIFFER");

const run = (command, args, capture = false) => {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    env: { ...process.env, PGCONNECT_TIMEOUT: "5" },
  });
  if (result.status !== 0) throw new Error(`${command.toUpperCase()}_FAILED`);
  return result.stdout?.trim() ?? "";
};
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const work = mkdtempSync(join(tmpdir(), "cael-restore-drill-"));
const schema = join(work, "schema.sql");
const migrationSchema = join(work, "migration-schema.sql");
const data = join(work, "data.sql");
const dump = (args) =>
  run(npx, ["supabase", "db", "dump", `--remote=${source.href}`, ...args]);
const psql = (file) =>
  run("psql", [
    target.href,
    "--no-psqlrc",
    "--set",
    "ON_ERROR_STOP=on",
    "--single-transaction",
    "--file",
    file,
  ]);
const query = [
  "select json_build_object(",
  "'migration_count',(select count(*) from supabase_migrations.schema_migrations),",
  "'auth_users',(select count(*) from auth.users),",
  "'organizations',(select count(*) from public.organizations),",
  "'sites',(select count(*) from public.sites),",
  "'audit_events',(select count(*) from public.audit_events),",
  "'public_tables',(select count(*) from information_schema.tables where table_schema='public')",
  ",'table_acl', (select md5(string_agg(n.nspname||'.'||c.relname||':'||coalesce(c.relacl::text,''),',' order by n.nspname,c.relname)) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('private','public'))",
  ",'function_acl', (select md5(string_agg(n.nspname||'.'||p.proname||':'||pg_get_function_identity_arguments(p.oid)||':'||coalesce(p.proacl::text,''),',' order by n.nspname,p.proname,pg_get_function_identity_arguments(p.oid))) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('private','public'))",
  ",'policy_signature', (select md5(string_agg(schemaname||'.'||tablename||':'||policyname||':'||coalesce(qual,'')||':'||coalesce(with_check,''),',' order by schemaname,tablename,policyname)) from pg_policies where schemaname='public')",
  ",'storage_buckets',(select count(*) from storage.buckets)",
  ",'pgmq_queues',(select count(*) from pg_tables where schemaname='pgmq' and tablename like 'q_%')",
  ")::text;",
].join(" ");

try {
  dump(["--file", schema]);
  dump(["--schema", "supabase_migrations", "--file", migrationSchema]);
  dump([
    "--schema",
    "auth,private,public,supabase_migrations",
    "--file",
    data,
    "--data-only",
    "--use-copy",
  ]);
  psql(schema);
  psql(migrationSchema);
  psql(data);
  const sourceFingerprint = run(
    "psql",
    [source.href, "--no-psqlrc", "--tuples-only", "--command", query],
    true,
  );
  const targetFingerprint = run(
    "psql",
    [target.href, "--no-psqlrc", "--tuples-only", "--command", query],
    true,
  );
  if (sourceFingerprint !== targetFingerprint)
    throw new Error("RESTORE_FINGERPRINT_MISMATCH");
  process.stdout.write(
    `${JSON.stringify({ status: "passed", target: "loopback", fingerprint: JSON.parse(sourceFingerprint) })}\n`,
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}
