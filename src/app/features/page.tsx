import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { publicTools, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Every Pixel_ai tool in one free studio: humanizer, free Flux image generation, private Kokoro voiceovers, chat, thinking, research, projects and cloud storage.",
  alternates: { canonical: `${siteUrl()}/features` },
  openGraph: { title: "Pixel_ai features", description: "One free creative workspace for words, images, voice, conversations and project storage.", url: `${siteUrl()}/features` },
};

const availabilityLabel: Record<string, string> = {
  available: "Ready to use",
  "needs-key": "Server key",
  unavailable: "Unavailable",
};

export default function FeaturesPage() {
  return (
    <main className="site-page">
      <SiteHeader active="/features" />
      <section className="shell-width page-hero">
        <div className="eyebrow-pill plain">EVERYTHING IN ONE STUDIO</div>
        <h1>Tools that stay out of<br /><span>your way.</span></h1>
        <p>Writing, visuals, voice, thinking and storage live together in one 100% free workspace, so your work keeps its context instead of scattering across tabs.</p>
        <div className="hero-actions">
          <Link className="button button-dark button-hero" href="/signup">Create your free account <span>↗</span></Link>
          <Link className="text-link" href="/tools">Browse individual tools <span>→</span></Link>
        </div>
      </section>

      <section className="shell-width feature-page-grid">
        {publicTools.map((tool) => (
          <article key={tool.slug} className={`feature-card feature-${tool.tone}`}>
            <div className="feature-card-top">
              <span>{tool.name.toUpperCase()}</span>
              <span className="feature-icon">{tool.icon}</span>
            </div>
            <div>
              <h2>{tool.tagline}</h2>
              <p>{tool.summary}</p>
              <span className={`availability-tag availability-${tool.availability}`}>{availabilityLabel[tool.availability]}</span>
            </div>
            <Link className="feature-open" href={`/tools/${tool.slug}`}>Read more <span>↗</span></Link>
          </article>
        ))}
      </section>

      <section className="shell-width feature-table-section">
        <h2>Included free for everyone</h2>
        <table className="compare-table public-compare">
          <thead>
            <tr><th>Capability</th><th>Included for every user</th></tr>
          </thead>
          <tbody>
            <tr><td>Access &amp; cost</td><td>100% free forever — zero paywalls or paid tiers</td></tr>
            <tr><td>Generations</td><td>Free creative runs across every connected tool, with a generous daily image allowance</td></tr>
            <tr><td>Projects &amp; library</td><td>Organise work with folders, tags, favourites and instant search</td></tr>
            <tr><td>Downloads &amp; exports</td><td>Text, images, WAV audio, chat transcripts, project and full account JSON</td></tr>
            <tr><td>Data ownership</td><td>Owner-checked private files, trash/restore and full account deletion</td></tr>
          </tbody>
        </table>
        <p className="page-note">Third-party AI services apply their own safety rules and API quotas. Pixel_ai reports what is connected rather than implying more.</p>
      </section>

      <SiteFooter />
    </main>
  );
}
