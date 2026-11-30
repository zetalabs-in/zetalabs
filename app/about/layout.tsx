import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "About Deo Saju · Founder of ZetaLabs, Kochi" },
  description:
    "About Deo Saju (deo.saju): developer and security engineer from Kochi, Kerala, and founder of ZetaLabs. Cloud, network and application security, open-source tools and projects.",
  alternates: { canonical: "/about" },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
