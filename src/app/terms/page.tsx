import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms covering Pixel_ai accounts, acceptable use, AI output and account management.",
  alternates: { canonical: `${siteUrl()}/terms` },
};

export default function TermsPage() {
  return (
    <main className="site-page">
      <SiteHeader />
      <section className="shell-width legal-page">
        <div className="eyebrow-pill plain">TERMS</div>
        <h1>Clear expectations, in plain language.</h1>
        <p className="legal-lead">
          This is a practical summary for an operator to adapt. It is not legal advice; have a professional review your final terms before
          launching publicly.
        </p>

        <h2>Your account</h2>
        <p>You are responsible for your credentials and for activity on your account. Use a strong password and sign out of shared devices. Accounts are for the person or organisation that created them.</p>

        <h2>Free access</h2>
        <p>Pixel_ai is provided free of charge with no subscriptions, paid tiers or paywalls. Workspace storage and project limits exist solely to protect shared infrastructure and may be adjusted by the operator.</p>

        <h2>Acceptable use</h2>
        <ul>
          <li>Do not generate unlawful content, or content that infringes someone else’s rights.</li>
          <li>Do not upload material you do not have the rights to store or process.</li>
          <li>Do not attempt to access another account’s projects, chats or stored files.</li>
          <li>Follow the terms of any connected provider, including Google’s generative AI policies.</li>
        </ul>

        <h2>AI output</h2>
        <p>AI output can be wrong, biased or unsuitable for your purpose. Review everything before publishing, especially facts, names, numbers and claims. Research answers cite public sources where available and clearly say when none were found. Generated images may carry provider watermarking.</p>

        <h2>Availability</h2>
        <p>Features that depend on third parties can change or become unavailable. When a provider is not configured, the app says so rather than faking a result. We may update or retire features as providers change.</p>

        <h2>Termination</h2>
        <p>You can delete your account at any time from Settings. The operator may suspend accounts that breach these terms or put the service at risk.</p>
      </section>
      <SiteFooter />
    </main>
  );
}
