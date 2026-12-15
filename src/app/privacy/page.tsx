import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Pixel_ai handles accounts, stored files, local AI processing, third-party providers and your data-deletion rights.",
  alternates: { canonical: `${siteUrl()}/privacy` },
};

export default function PrivacyPage() {
  return (
    <main className="site-page">
      <SiteHeader />
      <section className="shell-width legal-page">
        <div className="eyebrow-pill plain">PRIVACY</div>
        <h1>What we store, and what never leaves your device.</h1>
        <p className="legal-lead">
          This page explains how a Pixel_ai deployment handles your data. The operator of this installation is the data controller and may add
          further terms. Review it with your own legal and compliance requirements before launch.
        </p>

        <h2>Account data</h2>
        <p>We store your name, email address, hashed password and settings. Passwords use salted scrypt hashing. Sessions are random tokens stored as hashes and can be revoked individually or across all devices.</p>

        <h2>Your content</h2>
        <p>Projects, text, images, audio, uploads, chats and research reports are stored in this installation’s PostgreSQL database and are scoped to your account. Every read, download and export is checked against the signed-in owner.</p>

        <h2>Processing that stays local</h2>
        <p>Humanizing, local chat and Kokoro voiceover run inside your browser using open models. For those features, your text is not sent to an AI vendor to produce the output. Model files are downloaded from Hugging Face and cached by your browser.</p>

        <h2>Third-party processing</h2>
        <ul>
          <li><strong>Pollinations</strong> — image prompts are sent from our server to the free Pollinations image service to render your image. Their terms and retention policies apply.</li>
          <li><strong>OpenAI / DeepSeek / Groq</strong> — used only if the operator configures those keys and you select that provider.</li>
          <li><strong>Wikipedia</strong> — research queries are sent to its public search API.</li>
          <li><strong>Resend</strong> — optionally delivers verification and password-reset email.</li>
        </ul>

        <h2>Your controls</h2>
        <ul>
          <li>Download any individual file at any time.</li>
          <li>Export a project or your entire account as JSON, including stored media.</li>
          <li>Move files to trash and restore them, or delete them permanently.</li>
          <li>Delete your account, which removes your sessions, projects, chats and files.</li>
        </ul>

        <h2>Security</h2>
        <p>Access is authenticated per request, uploads are restricted to allowlisted formats, and user media is never served in a way that can execute on our origin.</p>

        <h2>Contact</h2>
        <p>Send privacy requests to the address listed on the contact page. The operator should replace it with a monitored mailbox before going live.</p>
      </section>
      <SiteFooter />
    </main>
  );
}
