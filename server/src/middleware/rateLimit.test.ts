import assert from "node:assert/strict";
import test from "node:test";
import type { NextFunction, Request, Response } from "express";
import { createAuthRateLimit, createFixedWindowLimiter } from "./rateLimit";

test("fixed-window limiter permits the configured number of requests", () => {
  const limiter = createFixedWindowLimiter({ limit: 2, windowMs: 10_000 });
  assert.deepEqual(limiter.consume("member-a", 1_000), {
    allowed: true,
    remaining: 1,
    resetAt: 11_000,
    retryAfterSeconds: 10,
  });
  assert.equal(limiter.consume("member-a", 2_000).allowed, true);
  assert.deepEqual(limiter.consume("member-a", 3_000), {
    allowed: false,
    remaining: 0,
    resetAt: 11_000,
    retryAfterSeconds: 8,
  });
});

test("fixed windows reset on time and keep identities isolated", () => {
  const limiter = createFixedWindowLimiter({ limit: 1, windowMs: 1_000 });
  assert.equal(limiter.consume("member-a", 2_000).allowed, true);
  assert.equal(limiter.consume("member-b", 2_000).allowed, true);
  assert.equal(limiter.consume("member-a", 2_999).allowed, false);
  assert.equal(limiter.consume("member-a", 3_000).allowed, true);
});

test("authentication limiter normalizes email and returns a retryable API error", () => {
  const middleware = createAuthRateLimit("test-login", "email", 1, 60_000);
  const headers = new Map<string, string | number>();
  let statusCode = 200;
  let responseBody: unknown;
  let nextCalls = 0;
  const request = { body: { email: "Member@Example.test" }, ip: "127.0.0.1", socket: { remoteAddress: "127.0.0.1" } } as unknown as Request;
  const response = {
    setHeader(name: string, value: string | number) { headers.set(name, value); return this; },
    status(value: number) { statusCode = value; return this; },
    json(value: unknown) { responseBody = value; return this; },
  } as unknown as Response;
  const next = (() => { nextCalls += 1; }) as NextFunction;

  middleware(request, response, next);
  middleware({ ...request, body: { email: "member@example.test" } } as Request, response, next);

  assert.equal(nextCalls, 1);
  assert.equal(statusCode, 429);
  assert.deepEqual(responseBody, { error: { code: "RATE_LIMITED", message: "Too many attempts. Please wait before trying again." } });
  assert.equal(Number(headers.get("Retry-After")) > 0, true);
});
