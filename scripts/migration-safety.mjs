import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Zero-downtime rules for SQL migrations. A rule matches one statement. Rules
// about locks on an existing table do not apply to a table that the same
// migration creates: nobody can be reading or writing it yet.
const rules = [
  { rule: "no-drop-table", pattern: /\bdrop\s+table\b/i },
  { rule: "no-drop-column", pattern: /\bdrop\s+column\b/i },
  { rule: "no-truncate", pattern: /\btruncate\b/i },
  {
    rule: "no-blocking-index",
    pattern: /\bcreate\s+(?:unique\s+)?index\s+(?!concurrently\b)/i,
    onExistingTable: true,
  },
  {
    rule: "no-immediate-column-default",
    pattern: /\badd\s+column\b[\s\S]*?\bdefault\b/i,
    onExistingTable: true,
  },
  {
    rule: "no-immediate-constraint-validation",
    // `unique/primary key using index` reuses an index built concurrently.
    pattern:
      /\badd\s+constraint\b(?![\s\S]*\bnot\s+valid\b)(?![\s\S]*\busing\s+index\b)/i,
    onExistingTable: true,
  },
];

const identifier = String.raw`(?:"(?:[^"]|"")+"|[a-z_][a-z0-9_$]*)`;
const qualifiedName = String.raw`(${identifier}(?:\s*\.\s*${identifier})?)`;
const createdTablePattern = new RegExp(
  String.raw`^\s*create\s+(?:(?:global|local)\s+)?(?:(?:temp|temporary|unlogged)\s+)?table\s+(?:if\s+not\s+exists\s+)?${qualifiedName}`,
  "i",
);
const indexTablePattern = new RegExp(
  String.raw`^\s*create\s+(?:unique\s+)?index\b[\s\S]*?\bon\s+(?:only\s+)?${qualifiedName}`,
  "i",
);
const alterTablePattern = new RegExp(
  String.raw`^\s*alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${qualifiedName}`,
  "i",
);

function normalizeName(name) {
  const parts = name
    .split(/\s*\.\s*/)
    .map((part) =>
      part.startsWith('"')
        ? part.slice(1, -1).replaceAll('""', '"')
        : part.toLowerCase(),
    );
  return parts.length === 1 ? `public.${parts[0]}` : parts.join(".");
}

/**
 * Splits SQL into statements. Comments are blanked out; quoted text and
 * dollar-quoted bodies stay part of their statement. `line` is the 1-based
 * line where the statement's first token starts.
 */
export function splitStatements(sql) {
  const statements = [];
  const dollarTag = /\$(?:[a-z_][a-z0-9_]*)?\$/iy;
  let parts = [];
  let line = 1;
  let startLine = null;
  let index = 0;
  const newlines = (chunk) => chunk.split("\n").length - 1;
  const push = () => {
    const text = parts.join("");
    if (text.trim()) statements.push({ text, line: startLine });
    parts = [];
    startLine = null;
  };
  const take = (chunk) => {
    const first = chunk.search(/\S/);
    if (startLine === null && first !== -1)
      startLine = line + newlines(chunk.slice(0, first));
    parts.push(chunk);
    line += newlines(chunk);
  };
  const blank = (chunk) => {
    const count = newlines(chunk);
    parts.push(count ? "\n".repeat(count) : " ");
    line += count;
  };
  const endOf = (found, fallback) =>
    found === -1 ? sql.length : found + fallback;

  while (index < sql.length) {
    const char = sql[index];
    let end;
    if (sql.startsWith("--", index)) {
      end = endOf(sql.indexOf("\n", index), 0);
      blank(sql.slice(index, end));
    } else if (sql.startsWith("/*", index)) {
      end = endOf(sql.indexOf("*/", index + 2), 2);
      blank(sql.slice(index, end));
    } else if (char === "'" || char === '"') {
      end = index + 1;
      while (end < sql.length) {
        if (sql[end] === char && sql[end + 1] === char) end += 2;
        else if (sql[end] === char) break;
        else end += 1;
      }
      end = Math.min(end + 1, sql.length);
      take(sql.slice(index, end));
    } else if (
      char === "$" &&
      ((dollarTag.lastIndex = index), dollarTag.test(sql))
    ) {
      const tag = sql.slice(index, dollarTag.lastIndex);
      end = endOf(sql.indexOf(tag, dollarTag.lastIndex), tag.length);
      take(sql.slice(index, end));
    } else if (char === ";") {
      push();
      end = index + 1;
    } else {
      end = index + 1;
      while (end < sql.length && !"-/'\"$;".includes(sql[end])) end += 1;
      take(sql.slice(index, end));
    }
    index = end;
  }
  push();
  return statements;
}

/**
 * Finds the zero-downtime problems in one migration. Each finding names the
 * rule, the line of the statement and the table it touches when one is known.
 */
export function inspectMigrationSql(sql) {
  const statements = splitStatements(sql);
  const created = new Set();
  for (const statement of statements) {
    const match = statement.text.match(createdTablePattern);
    if (match) created.add(normalizeName(match[1]));
  }

  const findings = [];
  for (const statement of statements) {
    const target =
      statement.text.match(indexTablePattern) ??
      statement.text.match(alterTablePattern);
    const table = target ? normalizeName(target[1]) : null;
    for (const { rule, pattern, onExistingTable } of rules) {
      if (!pattern.test(statement.text)) continue;
      if (onExistingTable && table && created.has(table)) continue;
      findings.push(
        table
          ? { rule, line: statement.line, table }
          : { rule, line: statement.line },
      );
    }
  }
  return findings;
}

export function fingerprint(sql) {
  return createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");
}

const findingKey = ({ rule, table }) => `${rule}:${table ?? "-"}`;

function countKeys(findings) {
  const counts = new Map();
  for (const finding of findings) {
    const key = findingKey(finding);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Reviewed findings, per migration file. A file is accepted only while its
 * content is the reviewed one and it has no finding beyond the reviewed ones.
 */
export function buildBaseline(migrations) {
  const files = {};
  for (const { name, sql } of migrations) {
    const findings = inspectMigrationSql(sql);
    if (!findings.length) continue;
    files[name] = {
      sha256: fingerprint(sql),
      findings: Object.fromEntries([...countKeys(findings)].sort()),
    };
  }
  return { files };
}

/**
 * Checks migrations against the baseline. Returns the problems: new findings,
 * and reviewed files whose content changed (migrations are append-only).
 */
export function checkMigrations(migrations, baseline) {
  const problems = [];
  for (const { name, sql } of migrations) {
    const findings = inspectMigrationSql(sql);
    const reviewed = baseline.files?.[name];
    if (reviewed && reviewed.sha256 !== fingerprint(sql)) {
      problems.push({ file: name, rule: "reviewed-migration-changed" });
      continue;
    }
    const allowed = new Map(Object.entries(reviewed?.findings ?? {}));
    const seen = new Map();
    for (const finding of findings) {
      const key = findingKey(finding);
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      if (count > (allowed.get(key) ?? 0))
        problems.push({ file: name, ...finding });
    }
  }
  return problems;
}

export function readMigrations(directory, names) {
  const files =
    names ??
    readdirSync(directory)
      .filter((name) => name.endsWith(".sql"))
      .sort();
  return files.map((name) => ({
    name,
    sql: readFileSync(join(directory, name), "utf8"),
  }));
}
