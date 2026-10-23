import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { publicTools, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "AI tools",
  description: "Browse every free Pixel_ai tool: humanizer, image studio, voiceover studio, chat, thinking, research, projects and storage.",
  alternates: { canonical: `${siteUrl()}/tools` },
};

export default function ToolsIndexPage() {
  return (
    <main className="site-page">
      <SiteHeader active="/tools" />
      <section className="shell-width page-hero">
        <div className="eyebrow-pill plain">THE TOOLBOX</div>
        <h1>Pick a place<br /><span>to begin.</span></h1>
        <p>Each tool is a focused part of the same free workspace. Open one, and everything you make lands in the same private library.</p>
      </section>
      <section className="shell-width feature-page-grid">
        {publicTools.map((tool) => (
          <article key={tool.slug} className={`feature-card feature-${tool.tone}`}>
            <div className="feature-card-top">
              <span>{tool.provider.toUpperCase()}</span>
              <span className="feature-icon">{tool.icon}</span>
            </div>
            <div>
              <h2>{tool.name}</h2>
              <p>{tool.summary}</p>
            </div>
            <Link className="feature-open" href={`/tools/${tool.slug}`}>Open details <span>↗</span></Link>
          </article>
        ))}
      </section>
      <SiteFooter />
    </main>
  );
}
