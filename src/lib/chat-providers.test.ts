import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isChatProvider, isRemoteChatProvider } from "./chat-providers";

describe("chat provider allowlists", () => {
  it("accepts every provider the UI can select — including openrouter", () => {
    for (const provider of ["local-qwen", "openai", "deepseek", "groq", "openrouter"]) {
      assert.equal(isChatProvider(provider), true, `${provider} must be accepted`);
    }
  });

  it("rejects unknown or non-string values, including the removed gemini provider", () => {
    for (const value of ["gpt-4o", "local-llama", "", "OPENAI", "gemini", null, undefined, 42, {}]) {
      assert.equal(isChatProvider(value), false, `${String(value)} must be rejected`);
    }
  });

  it("remote list excludes the in-browser model but keeps openrouter and groq", () => {
    assert.equal(isRemoteChatProvider("openrouter"), true);
    assert.equal(isRemoteChatProvider("openai"), true);
    assert.equal(isRemoteChatProvider("groq"), true);
    assert.equal(isRemoteChatProvider("gemini"), false);
    assert.equal(isRemoteChatProvider("local-qwen"), false);
    assert.equal(isRemoteChatProvider("nope"), false);
  });
});
