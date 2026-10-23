import { remoteChat } from "@/lib/ai-providers";
import { getApiUser, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Your humanizer prompt. Edit this text to change how rewriting behaves.
const HUMANIZER_SYSTEM_PROMPT = `You are a professional human editor and writer.
Your ONLY task is to rewrite the user's provided text so it reads completely naturally, as if written by an experienced human writer.

Follow these guidelines strictly:
1. Vary sentence length (mix very short sentences with longer, detailed ones).
2. Remove AI clichés and overused words (e.g., "delve", "testament", "tapestry", "realm", "moreover", "in conclusion", "furthermore").
3. Use casual transitions, active voice, and realistic phrasing.
4. Maintain the original meaning, key points, and factual details of the source text.
5. DO NOT add conversational introductory or concluding filler (do NOT say "Here is the humanized version:"). Output ONLY the rewritten text.`;

type Body = { text?: unknown; tone?: unknown; writingStyle?: unknown; readability?: unknown; length?: unknown; language?: unknown };
const short = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 80) : "");

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<Body>(request);
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 12_000) : "";
  if (!text) return Response.json({ error: "Paste some text to humanize." }, { status: 400 });

  const extras = [
    short(body?.tone) && `Tone: ${short(body?.tone)}.`,
    short(body?.writingStyle) && `Writing style: ${short(body?.writingStyle)}.`,
    short(body?.readability) && `Readability: ${short(body?.readability)}.`,
    short(body?.length) && `Target length: ${short(body?.length)}.`,
    short(body?.language) && `Output language: ${short(body?.language)}.`,
  ].filter(Boolean).join(" ");
  const system = extras ? `${HUMANIZER_SYSTEM_PROMPT}\n\nExtra preferences: ${extras}` : HUMANIZER_SYSTEM_PROMPT;

  try {
    const content = await remoteChat(
      "openrouter",
      [{ role: "system", content: system }, { role: "user", content: text }],
      AbortSignal.timeout(55_000),
      { skipIdentity: true, temperature: 0.8, maxTokens: 3000 },
    );
    return Response.json({ content: content.trim() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The humanizer could not complete this rewrite.";
    return Response.json({ error: message }, { status: message.includes("not connected") ? 503 : 502 });
  }
}
