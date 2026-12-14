"use client";

import Link from "next/link";
import { useState } from "react";

type Status = "ready" | "checking" | "verified" | "error";

// Email confirmation is a two-step flow: the emailed link only lands on this
// page (GET never consumes the token), and verification happens when the
// person clicks the button (POST). Mail scanners that prefetch links can no
// longer burn single-use verification tokens.
export default function VerifyEmailPage() {
  const [status, setStatus] = useState<Status>("ready");
  const [error, setError] = useState("");

  async function confirm() {
    setStatus("checking");
    setError("");
    try {
      const token = new URLSearchParams(window.location.search).get("token") || "";
      if (!token) throw new Error("This verification link is missing its token.");
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not verify this address.");
      setStatus("verified");
    } catch (caught) {
      setStatus("error");
      setError(caught instanceof Error ? caught.message : "Could not verify this address.");
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-content" style={{ gridColumn: "1 / -1" }}>
        <div className="auth-card">
          <div className="auth-top-link"><Link href="/login">← Back to sign in</Link></div>
          <div className="eyebrow-pill plain">CONFIRM YOUR EMAIL</div>
          <h1>{status === "verified" ? "You're verified." : "One click to secure your account."}</h1>
          <p className="auth-subtitle">
            {status === "verified"
              ? "Your email address is confirmed and your Pixel_ai account is fully secured."
              : "We only verify when you ask us to. Email links are never visited automatically, so scanners can't use up your confirmation."}
          </p>
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          {status === "verified" ? (
            <div className="notice notice-success" role="status">Email verified. Welcome aboard.</div>
          ) : null}
          <div className="tool-controls">
            {status !== "verified" && (
              <button className="button button-dark" onClick={confirm} disabled={status === "checking"}>
                {status === "checking" ? "Confirming…" : "Confirm my email"}
              </button>
            )}
            <Link className="button button-light" href={status === "verified" ? "/dashboard" : "/login"}>
              {status === "verified" ? "Open your studio →" : "Back to sign in"}
            </Link>
            {status === "verified" && <Link className="button button-light" href="/settings">Account settings</Link>}
          </div>
        </div>
      </section>
    </main>
  );
}
