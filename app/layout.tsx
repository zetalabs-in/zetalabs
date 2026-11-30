import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE = "https://zetalabs.in";
const TITLE = "Deo Saju · ZetaLabs | Developer & Security Engineer, Kochi";
const DESCRIPTION =
  "Deo Saju (deo.saju) is a full-stack, security and AI developer from Kochi, Kerala, and the founder of ZetaLabs. Walk through his hand-drawn 3D home to explore his projects.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: TITLE, template: "%s · Deo Saju · ZetaLabs" },
  description: DESCRIPTION,
  applicationName: "ZetaLabs",
  keywords: [
    "Deo Saju",
    "deo.saju",
    "d3osaju",
    "ZetaLabs",
    "zetalabs.in",
    "Deo Saju developer",
    "Deo Saju Kochi",
    "ZetaLabs Kochi",
    "full-stack developer Kochi",
    "security engineer Kerala",
    "penetration testing Kerala",
    "3D portfolio",
  ],
  authors: [{ name: "Deo Saju", url: SITE }],
  creator: "Deo Saju",
  publisher: "ZetaLabs",
  alternates: { canonical: "/" },
  category: "technology",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: SITE,
    siteName: "ZetaLabs · Deo Saju",
    locale: "en_IN",
    type: "profile",
    firstName: "Deo",
    lastName: "Saju",
    username: "d3osaju",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark scroll-smooth">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased crt-overlay bg-[#030303] text-gray-100 selection:bg-terminal-green/30 selection:text-terminal-green min-h-screen`}
      >
        <div className="absolute inset-0 -z-50 h-full w-full bg-[#030303] cyber-grid pointer-events-none" />
        {children}
        <Analytics />
      </body>
    </html>
  );
}

