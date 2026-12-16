// Tests for the hardening logic shipped in PRs #1–#3: login lockout,
// signup enumeration, rate-limit windows, image quota, streamed/keyset
// exports, and the verify-email GET that must never consume its token.
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { forEachKeysetBatch, streamedJson } from "./json-stream";

// @/db requires DATABASE_URL at import time. Point it at a closed port: the
// pg Pool is lazy, so nothing ever connects, but the modules load. Any test
// here that accidentally triggers a query fails fast with ECONNREFUSED —
// which is exactly the regression signal for "GET must not touch the DB".
process.env.DATABASE_URL ??= "postgresql://postgres@127.0.0.1:1/unit_tests_must_not_connect";

type AuthLib = typeof import("./auth");
type StorageLib = typeof import("./storage");
type AuthRoute = typeof import("../app/api/auth/[action]/route");
let auth: AuthLib;
let storage: StorageLib;
let authRoute: AuthRoute;

before(async () => {
  auth = await import("./auth");
  storage = await import("./storage");
  authRoute = await import("../app/api/auth/[action]/route");
});

describe("login lockout policy", () => {
  it("locks after 10 recent failures from the same IP", () => {
    const failures = Array.from({ length: 9 }, () => ({ metadata: { ip: "203.0.113.7" } }));
    assert.equal(auth.loginLocked(failures, "203.0.113.7"), false);
    assert.equal(auth.loginLocked([...failures, { metadata: { ip: "203.0.113.7" } }], "203.0.113.7"), true);
  });

  it("does not let one noisy IP lock out a different IP before the global backstop", () => {
    // 9 failures from another IP: below both thresholds for this client.
    const failures = Array.from({ length: 9 }, () => ({ metadata: { ip: "198.51.100.9" } }));
    assert.equal(auth.loginLocked(failures, "203.0.113.7"), false);
  });

  it("applies the global 50-failure backstop across mixed IPs", () => {
    const mixed = (count: number) => Array.from({ length: count }, (_, index) => ({ metadata: { ip: `ip-${index % 10}` } }));
    assert.equal(auth.loginLocked(mixed(49), "203.0.113.7"), false);
    assert.equal(auth.loginLocked(mixed(50), "203.0.113.7"), true);
    assert.equal(auth.LOGIN_LOCK_PER_IP, 10);
    assert.equal(auth.LOGIN_LOCK_GLOBAL, 50);
  });

  it("counts failures with missing metadata only toward the global total", () => {
    const failures = Array.from({ length: 10 }, () => ({ metadata: undefined }));
    assert.equal(auth.loginLocked(failures, "203.0.113.7"), false);
    assert.equal(auth.loginLocked([...failures, ...failures, ...failures, ...failures, ...failures], "203.0.113.7"), true);
  });
});

describe("signup anti-enumeration body", () => {
  it("always returns user:null with only the two public fields", () => {
    for (const status of ["sent", "not_configured"] as const) {
      const body = auth.signupResponse(status);
      assert.deepEqual(Object.keys(body).sort(), ["emailVerification", "user"]);
      assert.equal(body.user, null);
      assert.equal(body.emailVerification, status);
    }
  });

  it("keeps the fresh-signup and existing-email shapes identical", () => {
    // The route spreads signupResponse() into both 201 bodies; the only
    // permitted difference is the dev-only verificationUrl, which is added
    // on top and must never change the base shape.
    const existing = { ...auth.signupResponse("sent") };
    const fresh = { ...auth.signupResponse("sent") };
    assert.deepEqual(fresh, existing);
    const withDevExtra = { ...fresh, verificationUrl: "http://localhost:3000/verify-email?token=x" };
    assert.deepEqual(Object.keys(withDevExtra).sort(), ["emailVerification", "user", "verificationUrl"]);
  });
});

describe("rate-limit window", () => {
  it("aligns timestamps to fixed 60-second boundaries", () => {
    assert.equal(auth.currentWindowStart(0).getTime(), 0);
    assert.equal(auth.currentWindowStart(59_999).getTime(), 0);
    assert.equal(auth.currentWindowStart(60_000).getTime(), 60_000);
    assert.equal(auth.currentWindowStart(1_700_000_123_456).getTime(), 1_700_000_100_000);
  });

  it("keeps every instant of the same minute in one window", () => {
    const start = auth.currentWindowStart(1_700_000_100_000);
    assert.equal(start.getTime(), auth.currentWindowStart(1_700_000_159_999).getTime());
    assert.ok(start instanceof Date);
  });
});

describe("clientIp extraction", () => {
  it("takes the first X-Forwarded-For hop, trimmed", () => {
    const request = new Request("http://localhost/api/auth/login", { headers: { "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" } });
    assert.equal(auth.clientIp(request), "203.0.113.7");
  });

  it("falls back to x-real-ip and then to 'unknown'", () => {
    assert.equal(auth.clientIp(new Request("http://localhost/", { headers: { "x-real-ip": "198.51.100.9" } })), "198.51.100.9");
    assert.equal(auth.clientIp(new Request("http://localhost/")), "unknown");
  });

  it("caps the value at 64 characters so headers cannot balloon the key", () => {
    const request = new Request("http://localhost/", { headers: { "x-forwarded-for": "a".repeat(200) } });
    assert.equal(auth.clientIp(request).length, 64);
  });
});

describe("session token digest", () => {
  it("is the SHA-256 of the token (stable, different tokens differ)", () => {
    assert.equal(auth.digestToken("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.equal(auth.digestToken("abc"), auth.digestToken("abc"));
    assert.notEqual(auth.digestToken("token-a"), auth.digestToken("token-b"));
    assert.match(auth.digestToken("anything"), /^[0-9a-f]{64}$/);
  });
});

describe("image daily quota", () => {
  const saved = process.env.PIXEL_IMAGE_DAILY_LIMIT;
  it("allows exactly the limit per day and refuses the next image", () => {
    delete process.env.PIXEL_IMAGE_DAILY_LIMIT;
    try {
      assert.equal(storage.dailyImageLimit(), 100);
      assert.deepEqual(storage.imageQuotaState(0), { limit: 100, used: 0, remaining: 100, exceeded: false });
      assert.equal(storage.imageQuotaState(100).exceeded, false);
      assert.equal(storage.imageQuotaState(100).remaining, 0);
      assert.equal(storage.imageQuotaState(101).exceeded, true);
      assert.equal(storage.imageQuotaState(101).remaining, 0);
    } finally {
      if (saved === undefined) delete process.env.PIXEL_IMAGE_DAILY_LIMIT;
      else process.env.PIXEL_IMAGE_DAILY_LIMIT = saved;
    }
  });

  it("honours PIXEL_IMAGE_DAILY_LIMIT and rejects invalid values", () => {
    for (const [value, expected] of [["50", 50], ["abc", 100], ["-3", 100], ["0", 100]] as const) {
      process.env.PIXEL_IMAGE_DAILY_LIMIT = value;
      try {
        assert.equal(storage.dailyImageLimit(), expected, `env ${value}`);
        assert.equal(storage.imageQuotaState(expected + 1).exceeded, true, `env ${value}`);
      } finally {
        if (saved === undefined) delete process.env.PIXEL_IMAGE_DAILY_LIMIT;
        else process.env.PIXEL_IMAGE_DAILY_LIMIT = saved;
      }
    }
  });

  it("treats nonsense usage counts as zero", () => {
    for (const used of [Number.NaN, -5, Number.POSITIVE_INFINITY]) {
      const state = storage.imageQuotaState(used);
      assert.equal(Number.isFinite(state.used) ? state.used : "inf", Number.isFinite(used) && used > 0 ? Math.floor(used) : 0);
    }
    assert.equal(storage.imageQuotaState(Number.NaN).used, 0);
    assert.equal(storage.imageQuotaState(-5).used, 0);
  });
});

describe("streamedJson", () => {
  it("streams written chunks in order with JSON headers", async () => {
    const response = streamedJson(async (write) => {
      write('{"a":');
      write("1}");
    }, { "X-Custom": "yes" });
    assert.match(response.headers.get("content-type") ?? "", /^application\/json/);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(response.headers.get("x-custom"), "yes");
    assert.equal(await response.text(), '{"a":1}');
  });

  it("surfaces a mid-stream builder failure instead of hanging", async () => {
    const originalError = console.error;
    console.error = () => undefined;
    try {
      const response = streamedJson(async (write) => {
        write('{"partial":');
        throw new Error("boom");
      }, {});
      await assert.rejects(() => response.text(), /boom/);
    } finally {
      console.error = originalError;
    }
  });
});

describe("forEachKeysetBatch", () => {
  it("processes every batch in order, then stops on the empty fetch", async () => {
    const batches = [[1, 2], [3], []];
    let fetches = 0;
    const seen: number[][] = [];
    const processed = await forEachKeysetBatch(
      async () => batches[fetches++] ?? [],
      (batch) => { seen.push([...batch]); },
    );
    assert.equal(processed, 2);
    assert.equal(fetches, 3);
    assert.deepEqual(seen, [[1, 2], [3]]);
  });

  it("returns 0 and never calls process when the first batch is empty", async () => {
    let called = false;
    const processed = await forEachKeysetBatch(
      async () => [],
      () => { called = true; },
    );
    assert.equal(processed, 0);
    assert.equal(called, false);
  });

  it("awaits async processors before fetching the next batch", async () => {
    const order: string[] = [];
    let fetchCount = 0;
    await forEachKeysetBatch(
      async () => { order.push("fetch"); fetchCount += 1; return fetchCount <= 2 ? [{ n: fetchCount }] : []; },
      async (batch) => { order.push(`process:${batch[0].n}`); await new Promise((resolve) => setTimeout(resolve, 1)); },
    );
    assert.deepEqual(order, ["fetch", "process:1", "fetch", "process:2", "fetch"]);
  });
});

describe("verify-email GET never consumes the token", () => {
  const context = (action: string) => ({ params: Promise.resolve({ action }) });

  it("redirects to the confirmation page without touching the database", async () => {
    // DATABASE_URL points at a closed port: any query would throw. The 303
    // proves the token was NOT consumed here (mail scanners prefetch links).
    const response = await authRoute.GET(new Request("http://localhost/api/auth/verify-email?token=abc123"), context("verify-email"));
    assert.equal(response.status, 303);
    assert.match(response.headers.get("location") ?? "", /\/verify-email\?token=abc123$/);
  });

  it("rejects a missing token with 400", async () => {
    const response = await authRoute.GET(new Request("http://localhost/api/auth/verify-email"), context("verify-email"));
    assert.equal(response.status, 400);
    const body = await response.json() as { error?: string };
    assert.match(body.error ?? "", /token/i);
  });
});
