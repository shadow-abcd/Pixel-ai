import { getApiUser } from "@/lib/http";

export const dynamic = "force-dynamic";

type WikiResult = { title?: string; key?: string; description?: string; excerpt?: string };

export async function GET(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 240) || "";
  if (query.length < 3) return Response.json({ error: "Enter at least three characters to research." }, { status: 400 });
  try {
    const result = await fetch(`https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=6`, {
      headers: { Accept: "application/json", "User-Agent": "Pixel_ai/1.0 (research citations; https://pixelai.app)" },
      signal: AbortSignal.timeout(12_000),
      next: { revalidate: 120 },
    });
    if (!result.ok) return Response.json({ sources: [], provider: "Wikipedia search", note: `Wikipedia search returned ${result.status}; no independent web sources are available right now.` });
    const payload = await result.json();
    const sources = ((payload?.pages || []) as WikiResult[]).map((page) => ({
      title: page.title || "Wikipedia article",
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.key || page.title || "")}`,
      description: page.description || "",
      excerpt: String(page.excerpt || "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
    })).slice(0, 6);
    return Response.json({ sources, provider: "Wikipedia public search", note: sources.length ? "Sources are retrieved from Wikipedia's public search API; this is not a comprehensive web search." : "Wikipedia search found no matching pages. No source-backed conclusion will be invented." });
  } catch {
    return Response.json({ sources: [], provider: "Wikipedia public search", note: "The public search service is unavailable. Research can still help organize your question, but no citations will be fabricated." });
  }
}
