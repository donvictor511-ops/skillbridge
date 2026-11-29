import assert from "node:assert/strict";
import test from "node:test";
import { isTrustedBrowserOrigin } from "./requireTrustedOrigin";

const appOrigin = "https://skillbridge-three-omega.vercel.app";

test("allows write requests from the configured browser origin", () => {
  assert.equal(isTrustedBrowserOrigin("POST", appOrigin, appOrigin), true);
});

test("rejects cross-site browser writes", () => {
  assert.equal(
    isTrustedBrowserOrigin("POST", "https://attacker.example", appOrigin),
    false,
  );
});

test("does not apply origin checks to safe methods", () => {
  assert.equal(
    isTrustedBrowserOrigin("GET", "https://attacker.example", appOrigin),
    true,
  );
});

test("allows requests without Origin for non-browser API clients", () => {
  assert.equal(isTrustedBrowserOrigin("POST", undefined, appOrigin), true);
});
