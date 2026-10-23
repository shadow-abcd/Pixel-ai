import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { findPublicTool, publicTools, siteUrl } from "@/lib/site";

type ToolParams = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return publicTools.map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({ params }: ToolParams): Promise<Metadata> {
  const { slug } = await params;
  const tool = findPublicTool(slug);
  if (!tool) return { title: "Tool not found" };
  const url = `${siteUrl()}/tools/${tool.slug}`;
  return {
    title: tool.name,
    description: tool.summary,
    alternates: { canonical: url },
    openGraph: { title: `${tool.name} · Pixel_ai`, description: tool.summary, url, type: "article" },
  };
}

const availabilityLabel: Record<string, string> = {
  available: "Ready to use",
  "needs-key": "Server key",
  unavailable: "Unavailable",
};

export default async function ToolPage({ params }: ToolParams) {
  const { slug } = await params;
  const tool = findPublicTool(slug);
  if (!tool) notFound();
  const others = publicTools.filter((item) => item.slug !== tool.slug).slice(0, 3);

  return (
    <main className="site-page">
      <SiteHeader active="/tools" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: tool.faqs.map((faq) => ({
              "@type": "Question",
              name: faq.question,
              acceptedAnswer: { "@type": "Answer", text: faq.answer },
            })),
          }),
        }}
      />

      <section className="shell-width tool-hero">
        <div className="tool-hero-copy">
          <div className="breadcrumb-trail"><Link href="/tools">Tools</Link> <span>/</span> {tool.name}</div>
          <h1>{tool.tagline}</h1>
          <p>{tool.summary}</p>
          <div className="hero-actions">
            <Link className="button button-dark button-hero" href={tool.appPath}>Open {tool.name} <span>↗</span></Link>
            <Link className="text-link" href="/signup">Create a free account <span>→</span></Link>
          </div>
          <div className="tool-provider-row">
            <span className={`availability-tag availability-${tool.availability}`}>{availabilityLabel[tool.availability]}</span>
            <span className="tool-provider">{tool.provider}</span>
          </div>
          <p className="page-note">{tool.availabilityNote}</p>
        </div>
        <aside className="tool-hero-card">
          <span className="tool-hero-icon">{tool.icon}</span>
          <h2>What you get</h2>
          <ul>
            {tool.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}
          </ul>
        </aside>
      </section>

      <section className="shell-width tool-steps">
        <h2>How it works</h2>
        <ol>
          {tool.steps.map((step, index) => (
            <li key={step}><span>{index + 1}</span><p>{step}</p></li>
          ))}
        </ol>
      </section>

      {tool.faqs.length > 0 && (
        <section className="shell-width tool-faq">
          <h2>Common questions</h2>
          {tool.faqs.map((faq) => (
            <details key={faq.question}>
              <summary>{faq.question}</summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </section>
      )}

      <section className="shell-width tool-related">
        <h2>Keep exploring</h2>
        <div className="feature-page-grid">
          {others.map((item) => (
            <article key={item.slug} className={`feature-card feature-${item.tone}`}>
              <div className="feature-card-top"><span>{item.name.toUpperCase()}</span><span className="feature-icon">{item.icon}</span></div>
              <div><h3>{item.tagline}</h3><p>{item.summary}</p></div>
              <Link className="feature-open" href={`/tools/${item.slug}`}>Read more <span>↗</span></Link>
            </article>
          ))}
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
