import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";

const features = [
  { number: "01", label: "Words, with feeling", title: "Make every sentence sound like you.", copy: "Thoughtful text humanization, local-first AI chat, and research notes that stay in your workspace.", icon: "✳", tone: "peach" },
  { number: "02", label: "An image in mind", title: "Go from a spark to a finished frame.", copy: "Create images with Google's Gemini models, save the results, and keep every iteration close at hand.", icon: "◉", tone: "lilac" },
  { number: "03", label: "A voice that fits", title: "Bring your script to life, privately.", copy: "Kokoro neural voiceover runs on your device. Your script never needs to leave your browser.", icon: "♫", tone: "butter" },
];

export default function HomePage() {
  return (
    <main className="landing-page">
      <SiteHeader />

      <section className="landing-hero shell-width">
        <div className="hero-copy">
          <div className="eyebrow-pill"><span className="live-dot" /> YOUR IDEAS, ALL IN ONE PLACE</div>
          <h1>Make room for<br />your <span className="headline-italic">next idea.</span></h1>
          <p className="hero-description">An AI creative studio for writing, visuals, voice and the million little steps in between. Built around your work—not a folder full of tools.</p>
          <div className="hero-actions"><Link className="button button-dark button-hero" href="/signup">Open your studio <span>↗</span></Link><Link className="text-link" href="/features">See everything inside <span>→</span></Link></div>
          <div className="hero-proof"><div className="proof-avatar-stack"><span>A</span><span>M</span><span>J</span><span>+</span></div><p><strong>100% free forever.</strong> Every creative tool, your own private studio.</p></div>
        </div>
        <div className="hero-art" aria-label="A preview of the Pixel_ai creative workspace">
          <div className="hero-art-glow" />
          <div className="floating-note note-left"><span className="note-kicker">YOUR STUDIO</span><strong>Little by little,<br />a lot gets made.</strong><span className="note-footer"><i /> saved to Drafts</span></div>
          <div className="workspace-preview">
            <div className="preview-top"><div className="mini-brand"><span className="brand-mark tiny"><i /><i /><i /><i /></span> pixel_ai</div><span className="preview-dot-menu">•••</span></div>
            <div className="preview-welcome">MONDAY, A FRESH PAGE</div>
            <div className="preview-title">A quiet place<br /><em>to make things.</em></div>
            <div className="preview-grid">
              <div className="preview-tile tile-humanizer"><span className="tile-icon">✳</span><strong>Words, with feeling</strong><span>Humanizer · ready</span><div className="tiny-lines"><i /><i /><i /></div></div>
              <div className="preview-tile tile-image"><div className="sunset-sphere" /><span className="image-label">DREAM · 01</span></div>
              <div className="preview-tile tile-audio"><span className="waveform">▂▅▃▇▄▅▂▆▃▅</span><span>voiceover_01.wav</span><strong>00:14</strong></div>
            </div>
            <div className="preview-bottom"><span><i className="preview-live" /> Your ideas stay yours</span><span>100% FREE&nbsp; · &nbsp;∞ creations</span></div>
          </div>
          <div className="floating-note note-right"><span className="little-stars">✦</span><strong>One idea.<br />A hundred ways.</strong><span className="note-tag">HUMANIZER</span></div>
          <div className="art-caption">A studio that feels like yours. <span>01 — 04</span></div>
        </div>
      </section>

      <div className="trust-row shell-width"><span>THE ALL-IN-ONE CREATIVE WORKSPACE</span><div><span>WRITE</span><i /> <span>IMAGINE</span><i /> <span>LISTEN</span><i /> <span>MAKE</span></div><p>Completely free for every creator.</p></div>

      <section className="features-section" id="studio"><div className="shell-width"><div className="section-heading"><div><div className="eyebrow-pill plain">A LITTLE BIT OF EVERYTHING</div><h2>Your whole creative<br /><span>process, in one place.</span></h2></div><p>Start with a sentence. End somewhere you didn’t expect. Pixel_ai keeps every part of the journey connected.</p></div><div className="feature-grid">{features.map((feature) => <article className={`feature-card feature-${feature.tone}`} key={feature.number}><div className="feature-card-top"><span>{feature.number} / STUDIO</span><span className="feature-icon">{feature.icon}</span></div><div><div className="feature-label">{feature.label}</div><h3>{feature.title}</h3><p>{feature.copy}</p></div><Link href={feature.number === "01" ? "/tools/humanizer" : feature.number === "02" ? "/tools/image-studio" : "/tools/voiceover"} className="feature-open">Explore the tool <span>↗</span></Link></article>)}</div></div></section>

      <section className="possibilities-section shell-width"><div className="possibilities-copy"><div className="eyebrow-pill plain">A SPACE THAT CONNECTS THE DOTS</div><h2>Less switching.<br /><span>More making.</span></h2><p>Projects, conversations, drafts and exports all live together. Your creative work doesn't have to start over every time you open a new tool.</p><div className="connected-list"><div><span className="connected-icon icon-project">▧</span><p><strong>Projects that remember</strong><span>Keep related work beautifully together.</span></p><span className="connected-check">✓</span></div><div><span className="connected-icon icon-chat">↗</span><p><strong>Models that fit your day</strong><span>Private on-device AI, with providers you can add.</span></p><span className="connected-check">✓</span></div><div><span className="connected-icon icon-export">⇩</span><p><strong>Your work, actually yours</strong><span>Download, export, delete—anytime.</span></p><span className="connected-check">✓</span></div></div></div><div className="collection-board"><div className="board-label"><span>YOUR LITTLE CORNER</span><span>3 pieces · 1 project</span></div><div className="board-art art-one"><span>NOTES ON<br />SOMETHING GOOD</span><i>✳</i></div><div className="board-art art-two"><span className="board-photo-shape" /><span>quiet morning / 01</span></div><div className="board-art art-three"><span className="board-wave">▁▃▆▃▅▇▄▂▆▄</span><span>the words we kept.m4a</span></div><div className="board-foot"><span><i className="preview-live" /> Saved to Field notes</span><button aria-label="More options">•••</button></div></div></section>

      <section className="pricing-band"><div className="shell-width pricing-band-inner"><div><div className="eyebrow-pill pale">OPEN FOR EVERYONE</div><h2>100% free.<br /><span>Nothing held back.</span></h2><p>Every creative studio, unlimited generations, private project folders and full exports—completely free for everyone.</p><Link href="/features" className="text-link dark-link">Explore every tool <span>→</span></Link></div><div className="band-prices"><div className="band-price-card band-price-featured"><span>FREE · FOREVER</span><strong>$0</strong><small>Every tool · unlimited creations</small></div><div className="band-price-card"><span>PRIVATE WORKSPACE</span><strong>∞</strong><small>Projects · library · full exports</small></div></div></div></section>

      <section className="final-cta shell-width"><span className="cta-star">✳</span><div className="eyebrow-pill plain">YOUR NEXT IDEA IS WAITING</div><h2>Come as you are.<br /><span>Make something good.</span></h2><p>Every creative tool is free. No paywalls, no subscriptions, no pitch deck required.</p><Link href="/signup" className="button button-dark button-hero">Create your free account <span>↗</span></Link></section>
      <SiteFooter />
    </main>
  );
}
