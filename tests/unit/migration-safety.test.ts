import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildBaseline,
  checkMigrations,
  inspectMigrationSql,
  readMigrations,
  splitStatements,
  type MigrationBaseline,
} from "@/scripts/migration-safety.mjs";

const migrationsDirectory = join(process.cwd(), "supabase/migrations");
const baseline = JSON.parse(
  readFileSync(
    join(process.cwd(), "supabase/migration-safety-baseline.json"),
    "utf8",
  ),
) as MigrationBaseline;

describe("migration statements", () => {
  it("splits on semicolons outside quotes, dollar bodies and comments", () => {
    const statements = splitStatements(
      [
        "-- leading; comment",
        "select 'a;b', \"c;d\";",
        "create function f() returns void language plpgsql as $body$",
        "begin perform 1; end $body$;",
        "/* block; */ select 2;",
      ].join("\n"),
    );
    expect(statements.map(({ line }) => line)).toEqual([2, 3, 5]);
    expect(statements[0]?.text.trim()).toBe("select 'a;b', \"c;d\"");
    expect(statements[2]?.text).not.toContain("block");
  });
});

describe("zero-downtime rules", () => {
  it("flags locking changes to an existing table", () => {
    expect(
      inspectMigrationSql(
        [
          "create index sites_name_idx on public.sites (name);",
          "alter table public.knowledge_sources",
          "  add column approved_version_id uuid,",
          "  add constraint knowledge_sources_approved_version_fkey",
          "    foreign key (organization_id, approved_version_id)",
          "    references public.knowledge_versions (organization_id, id);",
          "alter table sites add column state text not null default 'active';",
        ].join("\n"),
      ),
    ).toEqual([
      { rule: "no-blocking-index", line: 1, table: "public.sites" },
      {
        rule: "no-immediate-constraint-validation",
        line: 2,
        table: "public.knowledge_sources",
      },
      { rule: "no-immediate-column-default", line: 7, table: "public.sites" },
    ]);
  });

  it("accepts the expand pattern on an existing table, across lines", () => {
    expect(
      inspectMigrationSql(
        [
          "create index concurrently if not exists sites_name_idx",
          "  on public.sites (name);",
          "alter table public.sites",
          "  add constraint sites_owner_fkey foreign key (owner_id)",
          "    references public.profiles (id)",
          "  not valid;",
          "alter table public.sites validate constraint sites_owner_fkey;",
          "alter table public.sites",
          "  add constraint sites_slug_key unique using index sites_slug_idx;",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("does not hold a table created in the same migration to the lock rules", () => {
    expect(
      inspectMigrationSql(
        [
          'create table if not exists public."Leads" (id uuid primary key, site_id uuid);',
          'create index leads_site_idx on public."Leads" (site_id);',
          "alter table \"Leads\" add column state text not null default 'new',",
          "  add constraint leads_site_fkey foreign key (site_id) references public.sites (id);",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("keeps destructive rules even for a new table", () => {
    expect(
      inspectMigrationSql(
        "create table public.scratch (id int);\ndrop table public.scratch;",
      ),
    ).toEqual([{ rule: "no-drop-table", line: 2 }]);
  });

  it("ignores rule words inside comments", () => {
    expect(
      inspectMigrationSql("-- no role may truncate or drop table\nselect 1;"),
    ).toEqual([]);
  });
});

describe("migration baseline", () => {
  const reviewed = {
    name: "1_old.sql",
    sql: "create index a_idx on public.sites (a);\n",
  };
  const recorded = buildBaseline([reviewed]);

  it("accepts the reviewed findings of an unchanged migration", () => {
    expect(checkMigrations([reviewed], recorded)).toEqual([]);
  });

  it("fails a new finding in a new migration", () => {
    expect(
      checkMigrations(
        [
          reviewed,
          { name: "2_new.sql", sql: "create index b_idx on public.sites (b);" },
        ],
        recorded,
      ),
    ).toEqual([
      {
        file: "2_new.sql",
        rule: "no-blocking-index",
        line: 1,
        table: "public.sites",
      },
    ]);
  });

  it("fails a reviewed migration whose content changed", () => {
    expect(
      checkMigrations(
        [
          {
            name: "1_old.sql",
            sql: `${reviewed.sql}create index c_idx on public.sites (c);\n`,
          },
        ],
        recorded,
      ),
    ).toEqual([{ file: "1_old.sql", rule: "reviewed-migration-changed" }]);
  });

  it("matches the same content checked out with CRLF line endings", () => {
    expect(
      checkMigrations(
        [{ ...reviewed, sql: reviewed.sql.replace(/\n/g, "\r\n") }],
        recorded,
      ),
    ).toEqual([]);
  });

  it("passes every migration in the repository", () => {
    expect(
      checkMigrations(readMigrations(migrationsDirectory), baseline),
    ).toEqual([]);
  });

  it("lists only migrations that exist", () => {
    const existing = new Set(readdirSync(migrationsDirectory));
    expect(
      Object.keys(baseline.files).filter((name) => !existing.has(name)),
    ).toEqual([]);
  });
});

describe("pgTAP files", () => {
  const directory = join(process.cwd(), "supabase/tests/database");

  it("start every file from the seed baseline inside its transaction", () => {
    const files = readdirSync(directory).filter((name) =>
      name.endsWith(".sql"),
    );
    expect(files.length).toBeGreaterThan(0);
    const missing = files.filter((name) => {
      const lines = readFileSync(join(directory, name), "utf8").split(/\r?\n/);
      const begin = lines.indexOf("begin;");
      return (
        begin === -1 ||
        lines[begin + 1] !== String.raw`\ir _support/seed_baseline.psql`
      );
    });
    expect(missing).toEqual([]);
  });
});
