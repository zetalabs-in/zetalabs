import { Caveat } from "next/font/google";
import Link from "next/link";
import Experience from "@/components/home/Experience";
import { getPortfolio } from "@/lib/github-timeline";
import { dishes, profile, skills } from "@/content/portfolio";

const caveat = Caveat({ subsets: ["latin"], weight: ["400", "600", "700"] });

export const revalidate = 3600;

const SITE = "https://zetalabs.in";

export default async function Home() {
  const { recent, archive } = await getPortfolio();

  // Structured data: tells search engines who Deo Saju is, that he founded ZetaLabs, and which profiles are his.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": `${SITE}/#deo-saju`,
        name: "Deo Saju",
        alternateName: ["deo.saju", "d3osaju"],
        url: SITE,
        image: `${SITE}/opengraph-image`,
        jobTitle: "Full-stack, Security & AI Developer",
        description: profile.about,
        address: { "@type": "PostalAddress", addressLocality: "Kochi", addressRegion: "Kerala", addressCountry: "IN" },
        knowsAbout: skills.map((s) => s.name),
        sameAs: ["https://github.com/d3osaju", "https://github.com/zetalabs-in", "https://deosaju.zetalabs.in", "https://securitytesting.zetalabs.in"],
      },
      {
        "@type": "Organization",
        "@id": `${SITE}/#zetalabs`,
        name: "ZetaLabs",
        alternateName: "zetalabs.in",
        url: SITE,
        logo: `${SITE}/logo.png`,
        founder: { "@id": `${SITE}/#deo-saju` },
        slogan: profile.tagline,
        address: { "@type": "PostalAddress", addressLocality: "Kochi", addressRegion: "Kerala", addressCountry: "IN" },
        email: "Openpages@proton.me",
        sameAs: ["https://github.com/zetalabs-in", "https://securitytesting.zetalabs.in"],
      },
      {
        "@type": "WebSite",
        "@id": `${SITE}/#website`,
        name: "ZetaLabs",
        alternateName: ["Deo Saju", "deo.saju", "ZetaLabs · Deo Saju"],
        url: SITE,
        publisher: { "@id": `${SITE}/#zetalabs` },
        author: { "@id": `${SITE}/#deo-saju` },
        inLanguage: "en",
      },
      {
        "@type": "ProfilePage",
        "@id": `${SITE}/#profile`,
        url: SITE,
        name: "Deo Saju · ZetaLabs",
        mainEntity: { "@id": `${SITE}/#deo-saju` },
        isPartOf: { "@id": `${SITE}/#website` },
      },
    ],
  };

  return (
    <main className={caveat.className}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      {/* Text version of the house: the same content as the 3D walk-through, for search engines and screen readers. */}
      <article className="sr-only">
        <h1>Deo Saju · ZetaLabs: developer and security engineer from Kochi, Kerala</h1>
        <p>
          Deo Saju (deo.saju, d3osaju on GitHub) is a full-stack, security and AI developer from Kochi, Kerala, and the founder of ZetaLabs (zetalabs.in). {profile.about}
        </p>
        <h2>Skills</h2>
        <ul>{skills.map((s) => <li key={s.name}>{s.name}: {s.blurb}</li>)}</ul>
        <h2>Recent projects</h2>
        <ul>{recent.map((e) => <li key={e.url}><a href={e.url}>{e.name}</a>{e.description ? ` · ${e.description}` : ""} ({e.language})</li>)}</ul>
        <h2>Project archive</h2>
        <ul>{archive.map((e) => <li key={e.url}><a href={e.url}>{e.name}</a>{e.description ? ` · ${e.description}` : ""} ({e.language}, {new Date(e.created).getUTCFullYear()})</li>)}</ul>
        <h2>Contact Deo Saju</h2>
        <ul>{dishes.map((d) => <li key={d.id}><a href={d.href}>{d.label}: {d.handle}</a></li>)}</ul>
        <p><Link href="/services">ZetaLabs security services</Link> · <Link href="/about">About Deo Saju</Link> · <Link href="/blog">Hacking blog</Link></p>
      </article>

      <div style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }}>
        <Experience events={recent} archive={archive} hand={caveat.style.fontFamily} />
      </div>
    </main>
  );
}
