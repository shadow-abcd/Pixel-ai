import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "./password";

describe("password hashing", () => {
  it("round-trips a correct password", () => {
    const stored = hashPassword("correct horse battery staple");
    assert.equal(verifyPassword("correct horse battery staple", stored), true);
  });

  it("rejects a wrong password", () => {
    const stored = hashPassword("PixelDemo2025!");
    assert.equal(verifyPassword("PixelDemo2024!", stored), false);
  });

  it("salts hashes so identical passwords differ", () => {
    assert.notEqual(hashPassword("same-password"), hashPassword("same-password"));
  });

  it("rejects tampered hashes", () => {
    const stored = hashPassword("a-strong-password");
    const [scheme, salt, expected] = stored.split("$");
    const flipped = expected[0] === "a" ? "b" : "a";
    assert.equal(verifyPassword("a-strong-password", `${scheme}$${salt}$${flipped}${expected.slice(1)}`), false);
  });

  it("rejects malformed stored values without throwing", () => {
    for (const bad of ["", "plaintext", "bcrypt$abc$def", "scrypt$salt$nothex", "scrypt$$deadbeef", "scrypt$salt$"]) {
      assert.equal(verifyPassword("anything", bad), false, `expected rejection for ${JSON.stringify(bad)}`);
    }
  });
});
