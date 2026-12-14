import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("accepts same-site relative paths", () => {
    assert.equal(safeNextPath("/dashboard"), "/dashboard");
    assert.equal(safeNextPath("/assets?q=hello"), "/assets?q=hello");
    assert.equal(safeNextPath("/chat?thread=abc"), "/chat?thread=abc");
  });

  it("rejects absolute URLs", () => {
    assert.equal(safeNextPath("https://evil.com"), "/dashboard");
    assert.equal(safeNextPath("http://evil.com/phish"), "/dashboard");
    assert.equal(safeNextPath("javascript:alert(1)"), "/dashboard");
  });

  it("rejects protocol-relative and backslash bypasses", () => {
    assert.equal(safeNextPath("//evil.com"), "/dashboard");
    assert.equal(safeNextPath("/\\/evil.com"), "/dashboard");
    assert.equal(safeNextPath("/\\evil.com"), "/dashboard");
  });

  it("rejects missing or non-path values", () => {
    assert.equal(safeNextPath(null), "/dashboard");
    assert.equal(safeNextPath(undefined), "/dashboard");
    assert.equal(safeNextPath(""), "/dashboard");
    assert.equal(safeNextPath("dashboard"), "/dashboard");
  });

  it("honors a custom fallback", () => {
    assert.equal(safeNextPath("https://evil.com", "/login"), "/login");
    assert.equal(safeNextPath("/settings", "/login"), "/settings");
  });
});
