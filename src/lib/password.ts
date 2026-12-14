import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Salted scrypt password hashing. Kept in its own module (no DB / Next imports)
// so it can be unit-tested without a DATABASE_URL.

const scryptOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64, scryptOptions).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [scheme, salt, expected] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !expected || !/^[\da-f]{128}$/i.test(expected)) return false;
  const actual = scryptSync(password, salt, 64, scryptOptions);
  const expectedBuffer = Buffer.from(expected, "hex");
  return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
}
