import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { root } from "./e2e-environment.mjs";

function cli(workdir, ...args) {
  const result = spawnSync(
    process.execPath,
    [
      resolve(root, "node_modules/supabase/dist/supabase.js"),
      ...args,
      "--workdir",
      workdir,
    ],
    {
      cwd: root,
      env: { ...process.env, DO_NOT_TRACK: "1" },
      // Supabase prints credentials to stdout on startup.
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Supabase ${args[0]} failed`);
}

export async function withFreshStack(run) {
  const parent = resolve(root, "tmp");
  mkdirSync(parent, { recursive: true });
  const workdir = mkdtempSync(resolve(parent, "e2e-db-"));
  const target = resolve(workdir, "supabase");
  // The CLI truncates long project IDs when naming containers. Keep the
  // stop filter identical to the ID actually used by start.
  const project = `cael-e2e-${randomUUID().slice(0, 18)}`;
  try {
    mkdirSync(target);
    for (const name of ["migrations", "templates", "seed.sql"]) {
      cpSync(resolve(root, "supabase", name), resolve(target, name), {
        recursive: true,
      });
    }
    // Keep the API port stable for --no-build. Never reuse a Docker volume.
    const config = readFileSync(resolve(root, "supabase/config.toml"), "utf8")
      .replace(
        /^project_id = "caelaisalesagent"\r?$/m,
        `project_id = "${project}"`,
      )
      .replace(
        /^(\w*port = )6542(\d)\r?$/gm,
        (_, key, digit) => `${key}5878${digit}`,
      );
    if (
      !config.includes(`project_id = "${project}"`) ||
      !config.includes("port = 58781")
    )
      throw new Error("Unexpected local Supabase configuration");
    writeFileSync(resolve(target, "config.toml"), config);
    try {
      cli(
        workdir,
        "start",
        "-x",
        "studio,imgproxy,edge-runtime,logflare,vector,supavisor,realtime,postgres-meta",
      );
      await run(workdir);
    } finally {
      cli(workdir, "stop", "--project-id", project, "--no-backup");
    }
  } finally {
    rmSync(workdir, { recursive: true, force: true });
  }
}
