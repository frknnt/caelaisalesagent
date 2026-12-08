import {
  inspectMigrationSql,
  type MigrationFinding,
} from "../../scripts/migration-safety.mjs";

// One set of rules for `npm run ops:migration-check` and this module.
export type MigrationSafetyFinding = MigrationFinding;

export function inspectZeroDowntimeMigration(sql: string) {
  const findings = inspectMigrationSql(sql);
  return { safe: findings.length === 0, findings };
}
