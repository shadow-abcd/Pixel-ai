import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { assets, chatMessages, chatThreads, generations, projects, usageEvents, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth";

const password = "PixelDemo2025!";
const showcaseSvg = (accent: string, label: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768" viewBox="0 0 1024 768"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#${accent}"/><stop offset="1" stop-color="#1d2152"/></linearGradient><radialGradient id="glow"><stop stop-color="#ffffff" stop-opacity=".85"/><stop offset="1" stop-color="#a4a0ff" stop-opacity="0"/></radialGradient></defs><rect width="1024" height="768" fill="url(#g)"/><circle cx="760" cy="200" r="260" fill="url(#glow)" opacity=".45"/><path d="M0 590Q170 505 350 580T700 560t324-30v238H0Z" fill="#111429" fill-opacity=".58"/><text x="72" y="660" fill="#fff" font-family="sans-serif" font-size="28" letter-spacing="5">PIXEL_AI • SAMPLE ARTWORK</text><text x="72" y="715" fill="#fff" font-family="sans-serif" font-size="16" opacity=".7">${label}</text></svg>`;

const demos: Array<{ email: string; name: string; project: string; color: string }> = [
  { email: "alex@pixelai.demo", name: "Alex Morgan", project: "The first draft", color: "8b7bff" },
  { email: "jordan@pixelai.demo", name: "Jordan Lee", project: "Brand launch campaign", color: "e5a656" },
  { email: "sam@pixelai.demo", name: "Sam Rivera", project: "Slow mornings · Film", color: "d1769e" },
  { email: "taylor@pixelai.demo", name: "Taylor Kim", project: "Atlas creative studio", color: "69b9ac" },
];

async function main() {
  for (const demo of demos) {
    let [user] = await db.select().from(users).where(eq(users.email, demo.email)).limit(1);
    if (!user) {
      [user] = await db.insert(users).values({
        email: demo.email,
        name: demo.name,
        passwordHash: hashPassword(password),
        verifiedAt: new Date(),
        settings: { theme: "light", language: "en", seedAccount: true },
      }).returning();
    }
    const [existingProject] = await db.select().from(projects).where(and(eq(projects.userId, user.id), eq(projects.name, demo.project))).limit(1);
    const project = existingProject ?? (await db.insert(projects).values({ userId: user.id, name: demo.project, description: "A sample Pixel_ai workspace. Make it your own.", color: demo.color === "8b7bff" ? "violet" : "amber" }).returning())[0];
    const existingAssets = await db.select({ id: assets.id }).from(assets).where(eq(assets.userId, user.id)).limit(1);
    if (!existingAssets.length) {
      const humanized = `A good idea usually starts smaller than you expect. This little workspace gives it room to grow: one clear brief, a few thoughtful experiments, and the freedom to make something that feels like you.\n\nBuilt from the original notes in this demo account — edit it, remix it, or use it as a starting point for the next thing.`;
      const svg = Buffer.from(showcaseSvg(demo.color, "Seed artwork — illustrative, not AI generated"), "utf8");
      const report = `# A slower, more intentional launch\n\nStart with one memorable idea, then let the smaller pieces support it.\n\n## A useful next step\n\nDraft three headlines in different voices, pick the one that sounds most like you, and test it with a small audience. Keep the claim specific and easy to verify.\n\n## Source note\n\nThis example has no external citations attached. Add your own verified sources before using it as research.`;
      await db.insert(assets).values([
        { userId: user.id, projectId: project.id, name: "Humanized launch copy.txt", kind: "text", content: humanized, mimeType: "text/plain; charset=utf-8", sizeBytes: Buffer.byteLength(humanized), prompt: "Make this launch announcement more natural, warm and concise.", metadata: { source: "seeded example", illustrative: true } },
        { userId: user.id, projectId: project.id, name: "Studio cover — sample art.svg", kind: "image", data: svg.toString("base64"), mimeType: "image/svg+xml", sizeBytes: svg.byteLength, prompt: "Illustrative sample cover created as a safe SVG placeholder.", metadata: { source: "seeded placeholder", illustrative: true } },
        { userId: user.id, projectId: project.id, name: "Launch research outline.md", kind: "research", content: report, mimeType: "text/markdown; charset=utf-8", sizeBytes: Buffer.byteLength(report), metadata: { source: "seeded example", citations: [] } },
      ]);
    }
    const [thread] = await db.select().from(chatThreads).where(and(eq(chatThreads.userId, user.id), eq(chatThreads.title, "A thoughtful brand launch"))).limit(1);
    if (!thread) {
      const [created] = await db.insert(chatThreads).values({ userId: user.id, projectId: project.id, title: "A thoughtful brand launch", folder: "Brand ideas", mode: "thinking", provider: "local-qwen", pinned: true }).returning();
      await db.insert(chatMessages).values([
        { threadId: created.id, role: "user", content: "Help me plan a small, welcoming launch for a neighborhood coffee shop." },
        { threadId: created.id, role: "assistant", content: "## A focused launch plan\n\n1. **Lead with one human story.** Introduce the people and place behind the shop.\n2. **Choose one clear invitation.** A quiet opening morning is easier to remember than a long list of promotions.\n3. **Make the details useful.** Include hours, location and an accessible way to ask questions.\n\n**Assumption:** this is a small local business with a limited launch budget.\n\n**Risk:** verify hours and offers before publishing so the announcement stays accurate.\n\nThis is an illustrative seed conversation, not a saved result from a remote AI provider." },
      ]);
    }
    const [exampleJob] = await db.select({ id: generations.id }).from(generations).where(and(eq(generations.userId, user.id), eq(generations.kind, "video"))).limit(1);
    if (!exampleJob) {
      await db.insert(generations).values([
        { userId: user.id, projectId: project.id, kind: "video", provider: "No provider configured", status: "needs_provider", prompt: "A five-second film of early morning light moving across a quiet studio.", error: "No video-generation provider is connected; this sample is a prompt only, not a generated video.", metadata: { sample: true, mode: "text-to-video" } },
        { userId: user.id, projectId: project.id, kind: "audio", provider: "Kokoro in-browser model", status: "example", prompt: "Welcome in. The coffee is fresh, and there is room to take your time.", metadata: { sample: true, note: "Render this example from Voiceover Studio; seed data never claims to contain generated audio." } },
        { userId: user.id, projectId: project.id, kind: "image", provider: "Pollinations Flux image model", status: "example", prompt: "A quiet sunrise over a small neighborhood coffee shop, soft editorial illustration.", metadata: { sample: true, note: "This is a prompt example; no image generation is claimed until you generate an image in Image Studio." } },
      ]);
    }
    await db.insert(usageEvents).values({ userId: user.id, kind: "seeded_workspace", units: 1, metadata: { demo: true } });
  }
  console.log(`Seeded Pixel_ai creator demo accounts (password: ${password}).`);
}

main().catch((error) => {
  console.error("Pixel_ai seed failed", error);
  process.exitCode = 1;
}).finally(async () => {
  await pool.end();
});
