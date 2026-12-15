# Pixel_ai

**One 100% free creative website and workspace for words, images, voice, conversations, projects and the little things between.**

Pixel_ai is a single Next.js App Router website and full-stack application backed by PostgreSQL and Drizzle ORM. Every tool, project folder, private asset library, chat history and data export is completely free for every user—with zero paid tiers, subscriptions or paywalls.

## AI tools and current availability

| Tool | Implementation | Notes |
|---|---|---|
| Humanizer Studio | Dedicated text humanizer, Humanizer Chat Q&A, and Prompt Humanizer with anti-AI cliché filters | 100% free and runs locally in your browser. Everything in this studio is tailored for text and prompt humanization, voice coaching, and authentic human cadence. |
| Pixel_ai Chat / Thinking | Pixel_ai conversational assistant (Local Qwen or connected providers: OpenAI, DeepSeek, Groq) | The assistant always identifies strictly as **Pixel_ai** (never third-party model names like DeepSeek, Claude, or ChatGPT). Supports general creative ideation, structured Thinking mode, and citation-backed Research mode, plus image attachments with Groq or OpenAI. |
| Image Studio | Pollinations Flux image generation (free, no key) | Keyless by default via the Pollinations Flux endpoint; optional `POLLINATIONS_API_KEY`. Supports aspect ratio, image size and 1–4 variations. The service applies its own fair-use limits. |
| Voiceover | Kokoro-82M ONNX via `kokoro-js`, generated locally in the browser | No Google TTS and no artificial app-side script-length limit. Long scripts are split at sentence boundaries, rendered and combined into WAV. |
| Research | Wikipedia public search API | Results link to returned articles. This is not comprehensive web search; unavailable sources are disclosed and citations are never fabricated. |
| Video | No video provider configured | Video Studio lets you write and save creative video briefs to your library while clearly reporting that video generation is unavailable rather than fabricating a clip. |

### Image generation provider note

Image Studio calls the free Pollinations Flux endpoint — keyless by default; set `POLLINATIONS_API_KEY` only if their gateway asks for one. The app has no Google dependency anywhere: chat providers are Local Qwen, OpenAI, DeepSeek, Groq and OpenRouter.

## Website structure

Pixel_ai combines a prerendered public marketing website and an authenticated creative workspace in one repository:

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Home page with hero, workspace preview, studio highlights and free-forever overview |
| `/features` | Public | Complete breakdown of all tools and capabilities included free for everyone |
| `/tools` | Public | Directory of all creative studios |
| `/tools/[slug]` | Public (SSG) | Dedicated pages for `humanizer`, `image-studio`, `voiceover`, `chat`, `projects` and `video-studio` |
| `/about`, `/contact` | Public | Product philosophy and operator contact channels |
| `/privacy`, `/terms` | Public | Privacy and terms pages ready for operator customisation |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Public | Account access and recovery |
| `/verify-email` | Public | Email confirmation page (click-to-confirm so mail scanners can't consume the token) |
| `/dashboard`, `/humanizer`, `/image-studio`, `/video-studio`, `/voiceover`, `/chat`, `/thinking`, `/research`, `/projects`, `/assets`, `/storage`, `/settings` | Authenticated | Private creative workspace; unauthenticated visits redirect to `/login` |
| `/api/*` | Authenticated | Owner-scoped JSON and file endpoints |
| `/index.html` | Public static | Standalone HTML landing page served from `public/index.html` |

SEO metadata, Open Graph tags, Twitter cards, `SoftwareApplication` and `FAQPage` structured data, `/sitemap.xml` and `/robots.txt` are built in.

> **API keys and deployment:** see [SETUP-GUIDE.md](./SETUP-GUIDE.md). It covers OpenRouter, Hugging Face video, Pollinations images, Kokoro and Vercel — including hosting limits such as Vercel's ~4.5 MB request-body cap, which rejects file uploads larger than that.

## Local setup

- Node.js 20.9+ (Node 22 supported)
- PostgreSQL 14+
- Internet access on first run when downloading browser ONNX models

```bash
cp .env.example .env
# Set DATABASE_URL for PostgreSQL.
npm install
npx drizzle-kit push
npx tsx scripts/seed.ts
npm run dev
```

Open `http://localhost:3000`. `/` serves the Next.js home page and `/index.html` serves the standalone static entry page.

## Database and demo accounts

- Drizzle schema: `src/db/schema.ts`
- Checked-in SQL migration & metadata: `drizzle/`
- Seed script: `npx tsx scripts/seed.ts`

| Demo email | Creator workspace | Password |
|---|---|---|
| `alex@pixelai.demo` | Alex · Writer | `PixelDemo2025!` |
| `jordan@pixelai.demo` | Jordan · Designer | `PixelDemo2025!` |
| `sam@pixelai.demo` | Sam · Filmmaker | `PixelDemo2025!` |
| `taylor@pixelai.demo` | Taylor · Researcher | `PixelDemo2025!` |

Change or disable demo accounts before exposing a public deployment. The login screen shows one-click demo chips only when `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=1` (set in `.env.example` for local use; leave unset in production so credentials are never advertised). Seeded cover graphics are illustrative SVGs, and sample video/audio/image entries are explicitly marked as examples rather than generated media.

## Environment variables

All variables are listed in `.env.example`:

- `DATABASE_URL` — PostgreSQL connection string.
- `APP_ORIGIN`, `NEXT_PUBLIC_APP_URL` — public site origins.
- `GROQ_API_KEY`, `GROQ_MODEL` — optional server-side Groq chat (default model `openai/gpt-oss-120b`).
- `OPENAI_API_KEY`, `OPENAI_MODEL` — optional server-side OpenAI chat.
- `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` — optional server-side DeepSeek chat.
- `RESEND_API_KEY`, `EMAIL_FROM` — optional verification and password-reset email delivery.
- `PIXEL_STORAGE_MB`, `PIXEL_MAX_PROJECTS` — optional equal-for-everyone storage and project safety caps.
- `PIXEL_IMAGE_DAILY_LIMIT` — images per user per day (default `100`, resets midnight UTC); caps image-generation volume.
- `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` — set to `1` to show one-click demo login chips (local development only; leave unset in production).

Never prefix API keys with `NEXT_PUBLIC_`.

## Authentication, ownership and privacy

- Email/password accounts use salted `scrypt` password hashing, single-use expiring verification/reset tokens (confirmation is click-to-confirm, so link prefetchers can't burn them), and revocable `HttpOnly`, `SameSite=Lax` sessions stored as SHA-256 hashes in PostgreSQL.
- Signup responses never reveal whether an email is already registered; the real owner gets a "you already have an account" notice instead.
- Every project, asset, chat thread, message, generation and export query is strictly scoped to the authenticated owner.
- Uploaded files are restricted to allowlisted MIME types and private downloads verify ownership on every request.

## Validation

```bash
npx next typegen
npm exec tsc -- --noEmit --pretty false
npm run build
```

`/api/health` verifies PostgreSQL connectivity.
