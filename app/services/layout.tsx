import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "ZetaLabs Security Services · by Deo Saju" },
  description:
    "ZetaLabs, founded by Deo Saju in Kochi: manual penetration testing, network auditing, secure code review, custom security tooling and DevSecOps for teams of any size.",
  alternates: { canonical: "/services" },
};

export default function ServicesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
