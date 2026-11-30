import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "Hacking Blog · ZetaLabs · Deo Saju" },
  description: "Security write-ups, field notes and research by Deo Saju and ZetaLabs.",
  alternates: { canonical: "/blog" },
};

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
