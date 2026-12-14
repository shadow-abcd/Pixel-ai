"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Mode = "login" | "signup" | "forgot" | "reset";
const demoAccounts = [
  { label: "Alex · Writer", email: "alex@pixelai.demo" },
  { label: "Jordan · Designer", email: "jordan@pixelai.demo" },
  { label: "Sam · Filmmaker", email: "sam@pixelai.demo" },
  { label: "Taylor · Researcher", email: "taylor@pixelai.demo" },
];

export function AuthForm({ mode }: { mode: Mode }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currentMode, setCurrentMode] = useState(mode);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get("token") || "");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    setLink("");
    const action = currentMode === "signup" ? "signup" : currentMode === "login" ? "login" : currentMode === "forgot" ? "forgot-password" : "reset-password";
    const body = action === "signup" ? { name, email, password }
      : action === "login" ? { email, password }
      : action === "forgot-password" ? { email }
      : { token, password };
    try {
      const response = await fetch(`/api/auth/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't complete that request. Please retry.");
      if (action === "login") {
        // Only allow same-site relative redirects to prevent open-redirect phishing.
        const requested = new URLSearchParams(window.location.search).get("next");
        const next = requested && requested.startsWith("/") && !requested.startsWith("//") && !requested.startsWith("/\\")
          ? requested
          : "/dashboard";
        window.location.assign(next);
        return;
      }
      if (action === "signup") {
        setMessage(result.emailVerification === "sent" ? "Your account is ready. A verification link is on its way to your inbox." : "Your account is ready. Add a mail provider to send verification links, or open the link below in this development environment.");
        if (result.verificationUrl) setLink(result.verificationUrl);
      } else if (action === "forgot-password") {
        setMessage(result.message || "If an account exists, a reset link will be sent.");
        if (result.resetUrl) setLink(result.resetUrl);
      } else {
        setMessage("Password updated. You can now sign in with your new password.");
        setCurrentMode("login");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const title = currentMode === "signup" ? "Make a little room." : currentMode === "login" ? "Good to see you again." : currentMode === "forgot" ? "Let’s get you back in." : "Choose a new password.";
  const subtitle = currentMode === "signup" ? "Your next idea is waiting. Every tool is free." : currentMode === "login" ? "Pick up right where the good ideas happen." : currentMode === "forgot" ? "We’ll send you a secure link if the account exists." : "Your reset link is one use and expires in 30 minutes.";
  const isForgot = currentMode === "forgot";
  const needsPassword = currentMode === "signup" || currentMode === "login" || currentMode === "reset";

  return (
    <main className="auth-page">
      <div className="auth-side-art">
        <Link className="brand-lockup auth-brand" href="/"><span className="brand-mark"><i /><i /><i /><i /></span><span>Pixel<span className="brand-ai">_ai</span></span></Link>
        <div className="auth-art-copy"><span className="eyebrow-pill pale">A STUDIO FOR WHAT’S NEXT</span><h2>Good ideas like<br />a little <em>space.</em></h2><p>Put the words, pictures, voice and all the in-between in one home.</p><div className="auth-art-stamp"><span>✳</span><small>ALL YOUR IDEAS.<br />ROOM TO BECOME.</small></div></div>
        <div className="auth-art-bottom"><span>100% FREE CREATIVE STUDIO</span><span>© PIXEL_AI, FOR YOU</span></div>
      </div>
      <section className="auth-content">
        <div className="auth-top-link">{currentMode === "signup" ? <>Already have an account? <Link href="/login">Log in</Link></> : currentMode === "login" ? <>New to Pixel_ai? <Link href="/signup">Create an account</Link></> : <Link href="/login">← Back to sign in</Link>}</div>
        <div className="auth-card">
          <div className="auth-mobile-brand"><span className="brand-mark"><i /><i /><i /><i /></span> Pixel_ai</div>
          <div className="eyebrow-pill plain">{currentMode === "signup" ? "YOUR STUDIO STARTS HERE" : currentMode === "login" ? "WELCOME BACK" : "SECURE ACCOUNT ACCESS"}</div>
          <h1>{title}</h1><p className="auth-subtitle">{subtitle}</p>
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          {message && <div className="notice notice-success" role="status">{message}{link && <a href={link} className="notice-link">{currentMode === "signup" ? "Verify this account ↗" : "Open secure link ↗"}</a>}{currentMode === "signup" && <Link href="/dashboard" className="notice-link">Open your studio →</Link>}</div>}
          {currentMode !== "signup" && <div className="auth-tabs"><button type="button" className={currentMode === "login" ? "active" : ""} onClick={() => { setCurrentMode("login"); setError(""); setMessage(""); }}>Log in</button><button type="button" onClick={() => { setCurrentMode("signup"); setError(""); setMessage(""); }}>Create account</button></div>}
          <form className="auth-form" onSubmit={submit}>
            {currentMode === "signup" && <label>Your name<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="How should we call you?" maxLength={80} required /></label>}
            {currentMode !== "reset" && <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" maxLength={254} required /></label>}
            {needsPassword && <label>Password<div className="password-wrap"><input type="password" autoComplete={currentMode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={currentMode === "login" ? "Your password" : "At least 10 characters"} minLength={currentMode === "login" ? 1 : 10} maxLength={200} required /><span>⌑</span></div></label>}
            {currentMode === "login" && <div className="auth-field-inline"><Link href="/forgot-password">Forgot password?</Link><span>Private · encrypted</span></div>}
            <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? <><span className="spinner" /> {currentMode === "forgot" ? "Sending secure link…" : "One moment…"}</> : currentMode === "signup" ? <>Create your free account <span>↗</span></> : currentMode === "login" ? <>Open your studio <span>↗</span></> : currentMode === "forgot" ? <>Send a reset link <span>↗</span></> : <>Update password <span>↗</span></>}</button>
          </form>
          {isForgot && <p className="auth-muted">We don’t disclose whether an email is registered.</p>}
          {currentMode === "login" && <div className="demo-login"><div className="demo-login-heading"><span>TAKE A LOOK AROUND</span><i /> <span>DEMO ACCOUNTS</span></div><p>Try a seeded workspace. Password for each: <code>PixelDemo2025!</code></p><div className="demo-chip-row">{demoAccounts.map((account) => <button key={account.email} onClick={() => { setEmail(account.email); setPassword("PixelDemo2025!"); setError(""); }} type="button">{account.label}</button>)}</div></div>}
          <p className="auth-privacy">By continuing, you agree to keep this a kind little corner of the internet. <span>🔒 Your files stay private to your account.</span></p>
        </div>
      </section>
    </main>
  );
}
