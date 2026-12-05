// Structured logs: one JSON object per line, `level` field so Loki detects it.
// info/debug go to stdout, warn/error to stderr. Never pass tokens, auth
// headers or note contents as fields.
import type { NextFunction, Request, Response } from "express";
import { redact } from "./vault/git";

export type Level = "debug" | "info" | "warn" | "error";

export function log(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, ...fields });
  (level === "warn" || level === "error" ? process.stderr : process.stdout).write(`${line}\n`);
}

// Error with its stack, secrets redacted.
export function errorFields(err: unknown): Record<string, unknown> {
  if (err instanceof Error) return { error: redact(err.message), stack: err.stack ? redact(err.stack) : undefined };
  return { error: redact(String(err)) };
}

// Path without the query string; id-like segments (uuids, long tokens) are
// masked since some public routes carry a request id or one-time flash id.
export function safePath(url: string): string {
  const path = url.split("?")[0].split("#")[0].slice(0, 200);
  return path
    .split("/")
    .map((s) => (s.length >= 16 && /\d/.test(s) ? ":id" : s))
    .join("/");
}

// One line per finished request: method, path, status, duration. /health 200 is skipped (probe noise).
export function accessLog(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    if (req.path === "/health" && res.statusCode === 200) return;
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const level: Level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
    log(level, "request", {
      method: req.method,
      path: safePath(req.originalUrl),
      status: res.statusCode,
      duration_ms: Math.round(ms * 10) / 10,
    });
  });
  next();
}
