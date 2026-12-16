# Pixel_ai: API keys, setup and deploy guide

## 0. What this project actually is

This zip is **not** the Emergent.sh layout from your plan. It is a full Next.js 16 app with a PostgreSQL database (Drizzle ORM), user accounts and a private asset library. That is fine, and it is more solid than a generated dashboard, but it changes a few things:

| Your plan | What the zip does now |
|---|---|
| OpenRouter for Chat | **Added.** Pick "OpenRouter (free models)" in the chat dropdown. |
| OpenRouter for Humanizer | **Added.** Uses your humanizer prompt, runs through OpenRouter when a key is set, otherwise falls back to the in-browser Qwen model. |
| Pollinations image generation | **Added.** The default and only image provider — free, no key. |
| Kokoro TTS via Hugging Face Space | **Not changed on purpose.** Kokoro already runs inside the browser (kokoro-js). No token, no quota. See section 6. |
| Wan2.1 video via HF Space | **Added.** Text to Video and Image to Video tabs call a Space you choose. |
| Free hosting on Vercel | Works, but the app needs a hosted Postgres (Neon or Supabase free tier). See section 7. |

Nothing was run against live services while I made these changes (my sandbox has no internet), so test each feature once with your own keys.

## 1. Where every key goes

All keys go in **environment variables**, never in the code and never in the browser.

* On your computer: a file named `.env` in the project root (same folder as `package.json`). Create it with `cp .env.example .env`.
* On Vercel: Project, Settings, Environment Variables.

| Variable | Get it from | Powers |
|---|---|---|
| `OPENROUTER_API_KEY` | https://openrouter.ai/keys | AI Chat, Humanizer |
| `OPENROUTER_MODEL` | https://openrouter.ai/models?q=free | Optional. Default `openrouter/free` |
| `HF_TOKEN` | https://huggingface.co/settings/tokens | Video (Text to Video, Image to Video) |
| `HF_VIDEO_SPACE`, `HF_VIDEO_ENDPOINT`, `HF_VIDEO_PARAMS` | The Space's "Use via API" page | Text to Video |
| `HF_I2V_SPACE`, `HF_I2V_ENDPOINT`, `HF_I2V_PARAMS` | Same | Image to Video |
| `POLLINATIONS_API_KEY` | https://enter.pollinations.ai | Optional. Only if image requests start failing with 401/403 |
| `GROQ_API_KEY` | https://console.groq.com/keys | Optional. Fast open-model chat (default `openai/gpt-oss-120b`) |
| `DATABASE_URL` | Local Postgres, Neon or Supabase | Everything (required) |

Rules: no quotes around values, no spaces around `=`, never prefix a key with `NEXT_PUBLIC_`, and restart `npm run dev` after any change.

## 2. Is it OK to use Copilot or the terminal?

Yes to both. The terminal is how you run the project, and Copilot is fine for editing files in VS Code. A few safe habits:

* Open the **unzipped folder** in VS Code (File, Open Folder), not the zip.
* Let Copilot edit code, but never paste your real keys into a chat window. Put them only in `.env`.
* `.env` must stay out of Git. The repo's `.gitignore` already excludes `.env` and `.env.*` (only `.env.example` is tracked) — don't remove those rules.
* After Copilot changes anything, run `npm run typecheck` and `npm run build`. If they pass, you are safe.

## 3. First run on your computer

You need Node.js 20.9 or newer (22 works) and PostgreSQL 14+.

```bash
unzip build-pixelai-ai-platform.zip
cd build-pixelai-ai-platform
cp .env.example .env        # then open .env and fill in the keys
npm install        # installs exactly the versions pinned in package-lock.json
npx drizzle-kit push        # creates the database tables
npx tsx scripts/seed.ts     # optional demo accounts, skip on a public site
npm run dev
```

Open http://localhost:3000, sign up, and try each studio.

No local Postgres? Create a free database on Neon (neon.com) or Supabase, copy its connection string into `DATABASE_URL`, and run the same commands.

## 4. OpenRouter (Chat and Humanizer)

1. Make an account at openrouter.ai and create a key at openrouter.ai/keys.
2. Put it in `.env` as `OPENROUTER_API_KEY=sk-or-v1-...`.
3. Leave `OPENROUTER_MODEL=openrouter/free`. That lets OpenRouter pick a free model that is up right now.
4. In the app: Chat, top-right dropdown, choose **OpenRouter (free models)**. The Humanizer uses it automatically once the key exists.

Good to know:
* Free models have tight daily request limits and get swapped out without warning. If you see 429 errors, set `OPENROUTER_FALLBACK_MODELS` to two or three other `:free` model ids from the models page, separated by commas.
* To change how the humanizer writes, edit the prompt text at the top of `src/app/api/ai/humanize/route.ts`.

## 4b. Groq (optional fast chat)

1. Make a key at console.groq.com/keys.
2. Put it in `.env` as `GROQ_API_KEY=gsk_...`.
3. Optionally set `GROQ_MODEL`. The default is `openai/gpt-oss-120b`, Groq's production model (the older `llama-3.3-70b-versatile` ID was retired in August 2026).
4. In the app: Chat, top-right dropdown, choose **Groq**.
5. Attach images in Chat (JPEG, PNG or WebP, up to 2MB). Groq serves them with its vision model — `GROQ_VISION_MODEL`, default `qwen/qwen3.8-27b` — because the text model `openai/gpt-oss-120b` cannot read images.

## 5. Image generation (Pollinations)

Nothing to set up. Image Studio always uses Pollinations Flux, and transient gateway failures (429/5xx/timeouts) are retried once automatically. The code tries the older keyless address first and switches to their newer gateway when `POLLINATIONS_API_KEY` is set. Their service has changed addresses before, so if images fail with 401 or 403, create a free key at enter.pollinations.ai and add it.

## 6. Kokoro voice (keep it local)

`kokoro-js` is already installed and runs in the visitor's browser. It needs no key and has no usage cap, so it beats a shared Hugging Face Space on every point that matters.

Why I did not wire the Space from your plan: the public `hexgrad/Kokoro-TTS` Space switches its API off for everyone except people who duplicate it. If you still want a Space route, duplicate the Space to your own Hugging Face account first, then call your copy with `@gradio/client`.

The first voiceover downloads the model (tens of MB), so expect a short wait.

## 7. Video (Wan2.1 on Hugging Face)

1. Make a **fine-grained or read token** at huggingface.co/settings/tokens and put it in `HF_TOKEN`.
2. Find a Wan2.1 Space. Search at huggingface.co/spaces for "Wan2.1". Pick one that shows **Running**.
3. Open it and scroll to the footer, then click **Use via API**. Note three things:
   * the Space name (`owner/space-name`) goes in `HF_VIDEO_SPACE`
   * the endpoint (for example `/generate_video`) goes in `HF_VIDEO_ENDPOINT`
   * the input names go in `HF_VIDEO_PARAMS` as JSON. Use `{{prompt}}` where the text belongs. Example: `{"prompt":"{{prompt}}","duration":3}`
4. For Image to Video do the same with the `HF_I2V_*` variables and use `{{image}}`.
5. Restart the dev server, open Video Studio, and generate.

Honest limits:
* Most free Wan2.1 Spaces run on ZeroGPU. Calls made with your token spend **your** daily free GPU time, which is small. Expect quota errors after a few clips. A Pro account raises it.
* Input names and endpoint names differ from Space to Space and change when the owner updates it. If you see "returned no video file", re-check the Use via API page.
* A clip can take several minutes. The route waits up to 4.5 minutes, then reports a timeout.

## 8. Deploy free on Vercel

1. Push the project to a GitHub repo (without `.env`).
2. On vercel.com, Add New Project, import the repo. Framework is detected as Next.js.
3. Add **every** variable from section 1 in Environment Variables. Set `DATABASE_URL` to your Neon or Supabase string, and set `APP_ORIGIN` and `NEXT_PUBLIC_APP_URL` to your final site address.
4. Create the tables once from your computer, pointing `DATABASE_URL` at the hosted database: `npx drizzle-kit push`.
5. Deploy. Check `https://your-site/api/health`.
6. Custom domain: Project, Settings, Domains. A free `*.vercel.app` address needs nothing extra.
7. Security headers (HSTS, clickjacking, MIME-sniffing, referrer and permissions policies) ship in `next.config.ts`, and `src/proxy.ts` adds a per-request nonce Content-Security-Policy (strict `script-src`, `frame-ancestors 'none'`, allowlists for the Hugging Face model CDN and blob: workers). Nothing to configure — but note the nonce CSP requires dynamic rendering, so pages render per request instead of being prerendered.

Watch out for these on free tiers (verify current limits on each provider's pricing page):
* **Function time:** the video route asks for 300 seconds. Your plan must allow that, or long videos will time out.
* **Response size:** Vercel limits non-streamed function responses to roughly 4.5 MB. This app serves images and videos from the database through a function, so large clips may not play on Vercel. Short clips usually fit. For serious video, host on a small VPS or move files to object storage.
* **Request size:** Vercel limits function *request* bodies to roughly 4.5 MB. This app accepts uploads up to 50 MB in the browser, so any single file over ~4.5 MB fails with a 413 on Vercel (smaller images, text and audio work fine). For large uploads on Vercel, chunk the file or store it in object storage; on a VPS/self-hosted Node server the limit does not apply.
* **Database size:** files are stored in Postgres as base64, which is about a third larger than the file. Free database tiers fill up fast with video.
* **Demo accounts:** do not run the seed script on a public site, or delete those users afterwards.
* Vercel's free Hobby plan is meant for personal, non-commercial projects.

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| "openrouter is not connected" | `OPENROUTER_API_KEY` missing or the server was not restarted |
| "groq is not connected" | `GROQ_API_KEY` missing or the server was not restarted |
| Chat shows 429 | Free model rate limit. Add fallbacks or wait |
| Humanizer still slow and weak | No OpenRouter key, so it is using the small in-browser model |
| "Video generation is not set up" | `HF_TOKEN` or `HF_VIDEO_SPACE` missing |
| "ZeroGPU quota exceeded" | Your free GPU time is used up. Wait or upgrade |
| Pollinations 401/403 | Add `POLLINATIONS_API_KEY` |
| Build error about `@gradio/client` | Delete `node_modules` and run `npm ci` (installs the pinned versions from `package-lock.json`) |
| `DATABASE_URL is required` | `.env` is missing or in the wrong folder |
