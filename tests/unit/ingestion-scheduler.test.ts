import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";

import { GET, HEAD, POST } from "@/app/api/internal/ingestion/route";
import * as runner from "@/lib/knowledge/ingestion-runner";
import {
  scheduleIngestion,
  shouldSchedule,
} from "@/lib/knowledge/ingestion-scheduler";

const token = "w".repeat(32);
const secret = "c".repeat(32);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("starts only on a configured local development server or an opted-in Node server", () => {
  const env = {
    NODE_ENV: "development",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    INGESTION_WORKER_TOKEN: token,
  };
  expect(shouldSchedule(env)).toBe(true);
  for (const override of [
    { INGESTION_WORKER_TOKEN: "short" },
    { INGESTION_SCHEDULER: "off" },
    { NEXT_PUBLIC_SUPABASE_URL: "https://localhost.example.com" },
    { NEXT_PUBLIC_SUPABASE_URL: "invalid" },
    { NODE_ENV: "production" },
    { VERCEL: "1", INGESTION_SCHEDULER: "on" },
  ])
    expect(shouldSchedule({ ...env, ...override })).toBe(false);
  expect(
    shouldSchedule({
      ...env,
      NODE_ENV: "production",
      INGESTION_SCHEDULER: "on",
    }),
  ).toBe(true);
});

it("keeps polling after an error and never overlaps an unfinished drain", async () => {
  vi.useFakeTimers();
  const logs = vi.spyOn(console, "log").mockImplementation(() => {});
  const run = vi
    .fn<() => Promise<number>>()
    .mockRejectedValueOnce(new Error("private content"))
    .mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve(1), 12_000)),
    )
    .mockResolvedValue(0);
  scheduleIngestion(run);
  await vi.advanceTimersByTimeAsync(21_000);
  expect(run).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(logs.mock.calls)).not.toContain("private content");
  await vi.advanceTimersByTimeAsync(6_000);
  expect(run).toHaveBeenCalledTimes(3);
});

it("processes a backlog until empty, with a fixed ceiling", async () => {
  const processNext = vi.fn(async () => true);
  expect(await runner.runIngestionBatch(12, { processNext })).toBe(12);
  expect(processNext).toHaveBeenCalledTimes(12);
  processNext.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  expect(await runner.runIngestionBatch(12, { processNext })).toBe(1);
  expect(processNext).toHaveBeenCalledTimes(14);
});

it("does not claim more after the time budget", async () => {
  vi.useFakeTimers();
  const processNext = vi.fn(async () => {
    vi.advanceTimersByTime(41_000);
    return true;
  });
  expect(await runner.runIngestionBatch(12, { processNext })).toBe(1);
  expect(processNext).toHaveBeenCalledTimes(1);
});

function request(method: string, authorization: string) {
  return new NextRequest("http://localhost/api/internal/ingestion", {
    method,
    headers: { authorization },
  });
}

it("isolates cron and manual authentication, refuses HEAD, and honors the worker kill switch", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const drain = vi.spyOn(runner, "runIngestionBatch").mockResolvedValue(0);
  vi.stubEnv("CRON_SECRET", secret);
  vi.stubEnv("INGESTION_WORKER_TOKEN", token);
  expect(HEAD().status).toBe(405);
  for (const header of [
    "",
    secret,
    "Bearer " + token,
    "Bearer " + "x".repeat(32),
  ]) {
    expect((await GET(request("GET", header))).status).toBe(404);
  }
  expect((await POST(request("POST", "Bearer " + secret))).status).toBe(404);
  vi.stubEnv("INGESTION_WORKER_TOKEN", "");
  expect((await GET(request("GET", "Bearer " + secret))).status).toBe(404);
  expect(drain).not.toHaveBeenCalled();
  vi.stubEnv("INGESTION_WORKER_TOKEN", token);
  expect(await (await POST(request("POST", "Bearer " + token))).json()).toEqual(
    { processed: false },
  );
  expect(drain).toHaveBeenCalledWith(1);
  drain.mockResolvedValueOnce(8);
  const response = await GET(request("GET", "Bearer " + secret));
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ processed: true, count: 8 });
  expect(drain).toHaveBeenCalledWith(12);
});
