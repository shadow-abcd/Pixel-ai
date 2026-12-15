import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description: "Why Pixel_ai exists: a calm, honest, 100% free AI studio where local-first tools run openly and your work stays yours.",
  alternates: { canonical: `${siteUrl()}/about` },
};

export default function AboutPage() {
  return (
    <main className="site-page">
      <SiteHeader active="/about" />
      <section className="shell-width page-hero">
        <div className="eyebrow-pill plain">WHY WE BUILT IT</div>
        <h1>Creative tools should<br /><span>feel honest.</span></h1>
        <p>Pixel_ai is one free workspace for writing, visuals, voice and thinking. It favours tools that genuinely work over long feature lists that quietly fail.</p>
      </section>

      <section className="shell-width about-grid">
        <article className="about-card">
          <span className="about-icon">✳</span>
          <h2>Local-first where it counts</h2>
          <p>Humanizing, chat and voiceover run inside your browser with open models. Your draft is processed locally rather than handed to a third-party AI vendor.</p>
        </article>
        <article className="about-card">
          <span className="about-icon">◉</span>
          <h2>Clear about what is connected</h2>
          <p>Image generation runs on the free Pollinations Flux service and says so. Video generation has no provider configured, so the app tells you plainly instead of showing a placeholder clip.</p>
        </article>
        <article className="about-card">
          <span className="about-icon">☁</span>
          <h2>Your work stays yours</h2>
          <p>Every file, chat and project belongs to your account. You can download anything, export a project or your whole account, empty the trash, or delete the account entirely.</p>
        </article>
        <article className="about-card">
          <span className="about-icon">✦</span>
          <h2>Completely free for everyone</h2>
          <p>Every tool, project folder and export is free with zero paywalls, subscriptions or locked features—so you can focus on making something good.</p>
        </article>
      </section>

      <section className="shell-width about-principles">
        <h2>What we will not do</h2>
        <ul>
          <li>Lock creative tools behind paywalls or paid tiers.</li>
          <li>Present a stock or placeholder file as an AI generation.</li>
          <li>Invent research citations when no source was found.</li>
          <li>Expose provider API keys to the browser.</li>
        </ul>
        <div className="hero-actions">
          <Link className="button button-dark button-hero" href="/signup">Start for free <span>↗</span></Link>
          <Link className="text-link" href="/contact">Talk to us <span>→</span></Link>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
