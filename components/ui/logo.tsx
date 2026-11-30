import { Caveat } from "next/font/google";

const caveat = Caveat({ subsets: ["latin"], weight: ["700"] });

/** The hand-inked Kerala house mark: the same drawing as the favicon and public/logo.svg. */
export function LogoMark({ className = "", shadow = true }: { className?: string; shadow?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" stroke="#141414" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {shadow && <rect x="8" y="8" width="53" height="53" rx="11" fill="#141414" stroke="none" />}
      <rect x="3.5" y="3.5" width="53" height="53" rx="11" fill="#fbf9f5" strokeWidth="3" />
      <path d="M10.5 47.5 H49.5" strokeWidth="3" />
      <path d="M17 31 V47.5 M43 31 V47.5" strokeWidth="3" />
      <path d="M7.5 33 Q12.5 32.5 15.5 29.5 L30 14.5 L44.5 29.5 Q47.5 32.5 52.5 33" strokeWidth="3.4" />
      <path d="M25 20 L30 14.5 L35 20 Z" fill="#141414" strokeWidth="1.6" />
      <path d="M25.5 47.5 V39.5 Q30 34 34.5 39.5 V47.5 Z" fill="#c2502e" strokeWidth="2.6" />
    </svg>
  );
}

interface LogoProps {
  variant?: "text" | "tagline" | "full";
  className?: string;
  /** kept for older call sites; the ink logo has no glow */
  glow?: boolean;
}

/** ZetaLabs · deo.saju wordmark in the hand-drawn style of the home page. Text inherits the current colour. */
export function Logo({ variant = "full", className = "" }: LogoProps) {
  if (variant === "tagline") {
    return <p className={`${caveat.className} text-xl leading-none ${className}`}>breaking in to keep them out.</p>;
  }
  return (
    <span className={`inline-flex select-none items-center gap-3 ${className}`} aria-label="ZetaLabs by Deo Saju">
      <LogoMark className={variant === "full" ? "h-14 w-14 shrink-0" : "h-10 w-10 shrink-0"} />
      <span className="flex flex-col">
        <span className={`${caveat.className} whitespace-nowrap leading-none ${variant === "full" ? "text-4xl" : "text-3xl"}`}>zetalabs</span>
        <span className="mt-1 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.25em] opacity-70">by deo.saju · Kochi</span>
        {variant === "full" && <span className={`${caveat.className} mt-1 whitespace-nowrap text-lg leading-none text-[#c2502e]`}>breaking in to keep them out.</span>}
      </span>
    </span>
  );
}
