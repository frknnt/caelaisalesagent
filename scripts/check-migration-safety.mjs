import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildBaseline,
  checkMigrations,
  inspectMigrationSql,
  readMigrations,
} from "./migration-safety.mjs";

// Usage:
//   node scripts/check-migration-safety.mjs              every migration, against the baseline
//   node scripts/check-migration-safety.mjs <file...>    only these files, against the baseline
//   node scripts/check-migration-safety.mjs --print-baseline
//
// The baseline lists the reviewed findings of migrations that are already
// applied. Migrations are append-only, so those findings cannot be fixed in
// place; anything else fails. See docs/runbooks/BACKUP_RESTORE_MIGRATIONS.md.

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDirectory = resolve(root, "supabase/migrations");
const baselinePath = resolve(root, "supabase/migration-safety-baseline.json");
const args = process.argv.slice(2);

if (args.includes("--print-baseline")) {
  // Printed for review only. Adding an entry is a deliberate, reviewed change.
  process.stdout.write(
    `${JSON.stringify(buildBaseline(readMigrations(migrationsDirectory)), null, 2)}\n`,
  );
  process.exit(0);
}

const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
const migrations = args.length
  ? args.map((file) => ({
      name: basename(file),
      sql: readFileSync(file, "utf8"),
    }))
  : readMigrations(migrationsDirectory);
const problems = checkMigrations(migrations, baseline);
const reviewed = migrations.reduce(
  (total, { name, sql }) =>
    total + (baseline.files?.[name] ? inspectMigrationSql(sql).length : 0),
  0,
);

if (problems.length) {
  process.stderr.write(
    `${JSON.stringify({ status: "failed", checked: migrations.length, problems })}\n`,
  );
  process.exit(1);
}
process.stdout.write(
  `${JSON.stringify({ status: "passed", checked: migrations.length, reviewedFindings: reviewed })}\n`,
);
