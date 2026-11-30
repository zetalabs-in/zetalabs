import { Caveat } from "next/font/google";
import Experience from "@/components/home/Experience";
import { getPortfolio } from "@/lib/github-timeline";

const caveat = Caveat({ subsets: ["latin"], weight: ["400", "600", "700"] });

export const revalidate = 3600;

export default async function Home() {
  const { recent, archive } = await getPortfolio();
  return (
    <main className={caveat.className}>
      <div style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }}>
        <Experience events={recent} archive={archive} hand={caveat.style.fontFamily} />
      </div>
    </main>
  );
}
