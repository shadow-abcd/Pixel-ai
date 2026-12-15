import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach the Pixel_ai team for support, provider configuration help or account and privacy requests.",
  alternates: { canonical: `${siteUrl()}/contact` },
};

export default function ContactPage() {
  return (
    <main className="site-page">
      <SiteHeader active="/contact" />
      <section className="shell-width page-hero">
        <div className="eyebrow-pill plain">WE’RE LISTENING</div>
        <h1>Say hello, or<br /><span>ask anything.</span></h1>
        <p>Support is handled by the person or team running this deployment. The addresses below are configured by the site owner.</p>
      </section>

      <section className="shell-width contact-grid">
        <article className="contact-card">
          <h2>Product &amp; support</h2>
          <p>Questions about the tools, your library, downloads or exports.</p>
          <a className="contact-link" href="mailto:support@example.com">support@example.com</a>
          <small>Replace with your real support address before launch.</small>
        </article>
        <article className="contact-card">
          <h2>Studio feedback</h2>
          <p>Ideas for new open models, creative tools or workflow improvements.</p>
          <a className="contact-link" href="mailto:hello@example.com">hello@example.com</a>
          <small>Replace with your real community address before launch.</small>
        </article>
        <article className="contact-card">
          <h2>Privacy &amp; data</h2>
          <p>Account deletion, data export or a question about how files are stored.</p>
          <a className="contact-link" href="mailto:privacy@example.com">privacy@example.com</a>
          <small>You can export or delete your data yourself in Settings.</small>
        </article>
      </section>

      <section className="shell-width contact-help">
        <h2>Before you write in</h2>
        <div className="contact-help-grid">
          <div><strong>Image generation failing?</strong><p>Images are free and keyless via Pollinations. If the service is busy or rate-limiting, Image Studio shows the exact provider error — retry in a moment.</p></div>
          <div><strong>First voiceover taking a moment?</strong><p>Kokoro downloads its voice model once and caches it locally in your browser for instant reuse.</p></div>
          <div><strong>Lost your password?</strong><p>Use the <Link href="/forgot-password">password reset</Link> page. Links are single-use and expire.</p></div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
