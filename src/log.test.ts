import assert from "node:assert/strict";
import { test } from "node:test";
import { log, safePath } from "./log";

function capture(stream: NodeJS.WriteStream, fn: () => void): string {
  let out = "";
  const orig = stream.write.bind(stream);
  stream.write = ((chunk: string) => ((out += chunk), true)) as typeof stream.write;
  try {
    fn();
  } finally {
    stream.write = orig;
  }
  return out;
}

test("log writes one JSON line with level; errors go to stderr", () => {
  const out = capture(process.stdout, () => log("info", "hello", { port: 3000 }));
  const o = JSON.parse(out);
  assert.equal(o.level, "info");
  assert.equal(o.msg, "hello");
  assert.equal(o.port, 3000);
  const err = capture(process.stderr, () => log("error", "boom"));
  assert.equal(JSON.parse(err).level, "error");
});

test("safePath drops the query and masks id-like segments", () => {
  assert.equal(safePath("/mcp?token=secret"), "/mcp");
  assert.equal(safePath("/access-requests/3f2b8c1e-aaaa-bbbb-cccc-1234567890ab/events?x=1"), "/access-requests/:id/events");
  assert.equal(safePath("/admin/inbox/12"), "/admin/inbox/12");
});
