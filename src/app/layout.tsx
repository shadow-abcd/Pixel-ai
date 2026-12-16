import type { Metadata } from "next";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { siteDescription, siteName, siteUrl } from "@/lib/site";
import "./globals.css";

const url = siteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(url),
  title: {
    default: "Pixel_ai — Make room for your next idea",
    template: "%s · Pixel_ai",
  },
  description: siteDescription,
  applicationName: siteName,
  keywords: [
    "free AI writing tool",
    "free AI humanizer",
    "AI image generator",
    "free text to speech",
    "AI voiceover",
    "free AI chat",
    "AI research assistant",
    "creative workspace",
  ],
  authors: [{ name: siteName }],
  creator: siteName,
  icons: { icon: "/favicon.svg" },
  alternates: { canonical: url },
  openGraph: {
    type: "website",
    siteName,
    title: "Pixel_ai — Make room for your next idea",
    description: siteDescription,
    url,
  },
  twitter: {
    card: "summary_large_image",
    title: "Pixel_ai — Make room for your next idea",
    description: siteDescription,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  category: "technology",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Nonce CSP (proxy.ts) can only nonce scripts during dynamic rendering,
  // so the whole tree renders per request. See proxy.ts for the policy.
  await connection();
  return (
    <html lang="en">
      <body className="antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              name: siteName,
              applicationCategory: "MultimediaApplication",
              operatingSystem: "Web",
              description: siteDescription,
              url,
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "USD",
                description: "100% free creative studio for everyone.",
              },
            }),
          }}
        />
        {children}
      </body>
    </html>
  );
}
