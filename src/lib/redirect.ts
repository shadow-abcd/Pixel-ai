// Post-login redirect targets must be same-site relative paths.
// Blocks open-redirect phishing via /login?next=https://evil.com (and the
// //host and /\host bypasses) while preserving normal in-app destinations.
export function safeNextPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) {
    return value;
  }
  return fallback;
}
