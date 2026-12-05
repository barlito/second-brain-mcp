import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { cleanup, makeTempDb, newRepo } from "./test-support/fixtures";
import { listen } from "./test-support/server";

makeTempDb();

let createApp: typeof import("./server").createApp;

before(async () => {
  ({ createApp } = await import("./server"));
});
after(cleanup);

test("access log: one JSON line per request, no query string, no auth header", async () => {
  let out = "";
  const orig = process.stdout.write.bind(process.stdout);
  const origErr = process.stderr.write.bind(process.stderr);
  const app = await listen(createApp({ vaultRoot: newRepo() }));
  try {
    process.stdout.write = ((c: string) => ((out += c), true)) as typeof process.stdout.write;
    process.stderr.write = ((c: string) => ((out += c), true)) as typeof process.stderr.write;
    const res = await fetch(`${app.baseUrl}/health/details?secret=hunter2`, { headers: { Authorization: "Bearer sbm_topsecret" } });
    assert.equal(res.status, 401);
    await new Promise((r) => setTimeout(r, 50));
  } finally {
    process.stdout.write = orig;
    process.stderr.write = origErr;
    await app.close();
  }
  const line = out.match(/\{"time":[^\n]*"msg":"request"[^\n]*\}/)?.[0];
  assert.ok(line, "no access log line");
  const o = JSON.parse(line);
  assert.deepEqual([o.level, o.method, o.path, o.status], ["warn", "GET", "/health/details", 401]);
  assert.equal(typeof o.duration_ms, "number");
  assert.ok(!line.includes("hunter2") && !line.includes("sbm_topsecret"));
});
