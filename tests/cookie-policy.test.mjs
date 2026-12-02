import assert from "node:assert/strict";
import test from "node:test";
import { secureCookieAttribute } from "../app/api/_lib/cookie-policy.ts";

test("session cookies are usable on HTTP LAN previews and Secure in production", () => {
  assert.equal(secureCookieAttribute("http://192.168.0.135:3010/api/tables"), "");
  assert.equal(secureCookieAttribute("http://localhost:3010/api/tables"), "");
  assert.equal(secureCookieAttribute("https://green-felt-club.example/api/tables"), "; Secure");
});
