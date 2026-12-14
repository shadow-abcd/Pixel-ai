import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isChatProvider, isRemoteChatProvider } from "./chat-providers";

describe("chat provider allowlists", () => {
  it("accepts every provider the UI can select — including openrouter", () => {
    for (const provider of ["local-qwen", "openai", "deepseek", "gemini", "openrouter"]) {
      assert.equal(isChatProvider(provider), true, `${provider} must be accepted`);
    }
  });

  it("rejects unknown or non-string values", () => {
    for (const value of ["gpt-4o", "local-llama", "", "OPENAI", null, undefined, 42, {}]) {
      assert.equal(isChatProvider(value), false, `${String(value)} must be rejected`);
    }
  });

  it("remote list excludes the in-browser model but keeps openrouter", () => {
    assert.equal(isRemoteChatProvider("openrouter"), true);
    assert.equal(isRemoteChatProvider("openai"), true);
    assert.equal(isRemoteChatProvider("local-qwen"), false);
    assert.equal(isRemoteChatProvider("nope"), false);
  });
});
