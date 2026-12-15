import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_GROQ_VISION_MODEL,
  MAX_IMAGE_BYTES,
  groqVisionModel,
  isVisionChatProvider,
  parseImageAttachment,
} from "./vision";

describe("vision provider allowlist", () => {
  it("accepts groq and openai, rejects everything else", () => {
    assert.equal(isVisionChatProvider("groq"), true);
    assert.equal(isVisionChatProvider("openai"), true);
    for (const provider of ["deepseek", "openrouter", "local-qwen", "gemini", "nope", ""]) {
      assert.equal(isVisionChatProvider(provider), false, provider);
    }
  });
});

describe("groq vision model", () => {
  it("defaults to Groq's current documented vision model", () => {
    assert.equal(groqVisionModel(), DEFAULT_GROQ_VISION_MODEL);
    assert.equal(DEFAULT_GROQ_VISION_MODEL, "qwen/qwen3.8-27b");
  });

  it("honours a GROQ_VISION_MODEL override", () => {
    const previous = process.env.GROQ_VISION_MODEL;
    process.env.GROQ_VISION_MODEL = "custom/vision-model";
    try {
      assert.equal(groqVisionModel(), "custom/vision-model");
    } finally {
      if (previous === undefined) delete process.env.GROQ_VISION_MODEL;
      else process.env.GROQ_VISION_MODEL = previous;
    }
  });
});

describe("parseImageAttachment", () => {
  it("accepts a small jpeg/png/webp data URL and reports its size", () => {
    const png = `data:image/png;base64,${"A".repeat(1_000)}`;
    const result = parseImageAttachment(png);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.mime, "image/png");
      assert.ok(result.bytes > 0);
      assert.ok(result.bytes <= MAX_IMAGE_BYTES);
      assert.equal(result.dataUrl, png);
    }
  });

  it("rejects non-string, empty and malformed values", () => {
    for (const value of [null, undefined, 42, {}, "", "not a url", "data:image/png,raw", "data:text/html;base64,PGJvZHk+"]) {
      const result = parseImageAttachment(value);
      assert.equal(result.ok, false, String(value));
    }
  });

  it("rejects unsupported image types such as gif", () => {
    const result = parseImageAttachment("data:image/gif;base64,R0lGODlhAQABAAAAACw=");
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /JPEG, PNG or WebP/);
  });

  it("rejects images above the 2MB decoded cap", () => {
    const oversize = `data:image/jpeg;base64,${"A".repeat(Math.ceil((MAX_IMAGE_BYTES + 1024) * 4 / 3))}`;
    const result = parseImageAttachment(oversize);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /2MB or smaller/);
  });
});
