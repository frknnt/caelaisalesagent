export interface MigrationStatement {
  text: string;
  line: number;
}

export interface MigrationFinding {
  rule: string;
  line: number;
  table?: string;
}

export interface MigrationFile {
  name: string;
  sql: string;
}

export interface MigrationBaseline {
  about?: string;
  files: Record<
    string,
    { sha256: string; findings: Record<string, number>; note?: string }
  >;
}

export interface MigrationProblem {
  file: string;
  rule: string;
  line?: number;
  table?: string;
}

export function splitStatements(sql: string): MigrationStatement[];
export function inspectMigrationSql(sql: string): MigrationFinding[];
export function fingerprint(sql: string): string;
export function buildBaseline(migrations: MigrationFile[]): MigrationBaseline;
export function checkMigrations(
  migrations: MigrationFile[],
  baseline: MigrationBaseline,
): MigrationProblem[];
export function readMigrations(
  directory: string,
  names?: string[],
): MigrationFile[];
