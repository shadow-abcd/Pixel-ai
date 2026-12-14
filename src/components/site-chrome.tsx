import Link from "next/link";
import { siteNav } from "@/lib/site";

export function SiteHeader({ active }: { active?: string }) {
  return (
    <header className="site-header">
      <nav className="landing-nav shell-width" aria-label="Main">
        <Link className="brand-lockup" href="/" aria-label="Pixel_ai home">
          <span className="brand-mark"><i /><i /><i /><i /></span>
          <span>Pixel<span className="brand-ai">_ai</span></span>
        </Link>
        <div className="landing-nav-links">
          {siteNav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={active === item.href ? "page" : undefined} className={active === item.href ? "nav-active" : undefined}>
              {item.label}
            </Link>
          ))}
        </div>
        <div className="landing-nav-actions">
          <Link className="nav-signin" href="/login">Log in</Link>
          <Link className="button button-dark button-small" href="/signup">Start creating <span>↗</span></Link>
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell-width site-footer-inner">
        <div className="site-footer-brand">
          <Link className="brand-lockup" href="/">
            <span className="brand-mark"><i /><i /><i /><i /></span>
            <span>Pixel<span className="brand-ai">_ai</span></span>
          </Link>
          <p>A calm, 100% free studio for the things you haven’t made yet.</p>
        </div>
        <div className="site-footer-columns">
          <div>
            <h3>Studios</h3>
            <Link href="/tools/humanizer">AI Humanizer Studio</Link>
            <Link href="/tools/chat">Pixel_ai Chat &amp; Reasoning</Link>
            <Link href="/tools/image-studio">Image Studio</Link>
            <Link href="/tools/voiceover">Voiceover Studio</Link>
            <Link href="/tools/projects">Projects &amp; storage</Link>
          </div>
          <div>
            <h3>Product</h3>
            <Link href="/features">Features</Link>
            <Link href="/tools">All tools</Link>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/about">About</Link>
            <Link href="/contact">Contact</Link>
          </div>
          <div>
            <h3>Account</h3>
            <Link href="/login">Log in</Link>
            <Link href="/signup">Create account</Link>
            <Link href="/forgot-password">Reset password</Link>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- /index.html is a static file, not an app route; Link navigation would break it */}
            <a href="/index.html">Static entry</a>
          </div>
          <div>
            <h3>Legal</h3>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
      </div>
      <div className="shell-width site-footer-bottom">
        <span>© {new Date().getFullYear()} Pixel_ai</span>
        <span>100% free creative studio for everyone</span>
      </div>
    </footer>
  );
}
