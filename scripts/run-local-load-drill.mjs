const rawUrl = process.env.CAEL_LOAD_DRILL_URL?.trim();
if (!rawUrl) throw new Error("CAEL_LOAD_DRILL_URL_MISSING");
const url = new URL(rawUrl);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  throw new Error("LOAD_DRILL_MUST_BE_LOOPBACK");
const requests = Number(process.env.CAEL_LOAD_DRILL_REQUESTS ?? "250");
const concurrency = Number(process.env.CAEL_LOAD_DRILL_CONCURRENCY ?? "20");
if (
  !Number.isSafeInteger(requests) ||
  !Number.isSafeInteger(concurrency) ||
  requests < 1 ||
  requests > 10_000 ||
  concurrency < 1 ||
  concurrency > 100
)
  throw new Error("LOAD_DRILL_LIMIT_INVALID");

const latencies = [];
const statuses = new Map();
let cursor = 0;
const worker = async () => {
  while (cursor < requests) {
    cursor += 1;
    const started = performance.now();
    const response = await fetch(url, { redirect: "manual" });
    latencies.push(performance.now() - started);
    statuses.set(response.status, (statuses.get(response.status) ?? 0) + 1);
    await response.arrayBuffer();
  }
};
await Promise.all(Array.from({ length: concurrency }, worker));
latencies.sort((a, b) => a - b);
const p95Ms = latencies[Math.ceil(latencies.length * 0.95) - 1];
const serverErrors = [...statuses.entries()]
  .filter(([status]) => status >= 500)
  .reduce((sum, [, count]) => sum + count, 0);
const result = {
  requests,
  concurrency,
  p95Ms: Math.round(p95Ms ?? 0),
  statuses: Object.fromEntries(statuses),
  passed: serverErrors === 0 && (p95Ms ?? Infinity) <= 2_000,
};
process.stdout.write(`${JSON.stringify(result)}\n`);
if (!result.passed) process.exit(1);
