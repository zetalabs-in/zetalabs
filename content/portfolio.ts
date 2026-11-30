// Everything personal lives here. Edit freely: the house redraws itself from this file.
export const profile = {
  name: "deo.saju",
  studio: "ZetaLabs",
  role: "Full-stack · Security · AI developer",
  tagline: "Breaking in to keep them out.",
  location: "Kochi, Kerala",
  since: 2024,
  github: "d3osaju",
  studioGithub: "zetalabs-in",
  about:
    "I build secure, fast and slightly unreasonable software: web apps, AI assistants, and offensive and defensive security tooling. Come in, take your shoes off, and look around.",
};

export const skills: { name: string; blurb: string }[] = [
  { name: "TypeScript", blurb: "My daily driver. Most of my repositories, including this house, are TypeScript." },
  { name: "Python", blurb: "AI assistants (Kai), automation and quick security tooling." },
  { name: "Next.js", blurb: "App Router, server components, edge middleware. zetalabs.in runs on it." },
  { name: "React", blurb: "Interfaces that feel physical: motion, gestures and fast state." },
  { name: "Three.js", blurb: "WebGL scenes and custom shaders, like the ink renderer drawing this page." },
  { name: "C#", blurb: "Desktop and backend builds such as hirethemnow." },
  { name: "JavaScript", blurb: "Agent platforms such as SynCoLab, and everything that runs in a browser." },
  { name: "Supabase", blurb: "Postgres, auth and storage behind the blog and admin." },
  { name: "Pentesting", blurb: "Manual penetration testing and vulnerability research." },
  { name: "Networks", blurb: "Network auditing, firewalls, VPC hardening." },
  { name: "DevSecOps", blurb: "Security baked into CI/CD pipelines." },
  { name: "AI agents", blurb: "LLM assistants, tool use and multi-agent data pipelines." },
];

export const frames = [
  { kind: "portrait", title: "That's me", text: "deo.saju: one person, a lot of terminals. Developer and security engineer from Kochi, building as d3osaju and running ZetaLabs. Shipping since 2024." },
  { kind: "map", title: "Home", text: "Based in Kerala, India. God's own country, and the inspiration for this house: sloped tiled roofs, a nadumuttam courtyard and a swing on the sit-out." },
  { kind: "shield", title: "Security", text: "Penetration testing, network auditing, secure code review and DevSecOps. I break things so they stay unbroken." },
  { kind: "brain", title: "AI", text: "Kai, the Linux AI assistant. SynCoLab, an agent-powered synthetic data lab. Peekaboo. I like machines that think." },
  { kind: "code", title: "Craft", text: "Clean TypeScript, fast UIs and careful details, from the drawbridge to the last pixel." },
  { kind: "quote", title: "Motto", text: "Breaking in to keep them out." },
];

export const dishes = [
  { id: "github", label: "GitHub", handle: "@d3osaju", href: "https://github.com/d3osaju", tool: "knife" as const, color: 0x2b2b2b, glyph: "GH" },
  { id: "mail", label: "Email", handle: "deosaju2260@gmail.com", href: "mailto:deosaju2260@gmail.com", tool: "fork" as const, color: 0xd9463b, glyph: "@" },
  { id: "site", label: "My site", handle: "deosaju.zetalabs.in", href: "https://deosaju.zetalabs.in", tool: "spoon" as const, color: 0xe0a030, glyph: "~" },
  { id: "web", label: "ZetaLabs", handle: "zetalabs.in · @zetalabs-in", href: "https://zetalabs.in", tool: "fork" as const, color: 0x1e88c8, glyph: "Z" },
  { id: "blog", label: "Blog", handle: "securitytesting.zetalabs.in", href: "https://securitytesting.zetalabs.in", tool: "spoon" as const, color: 0x2e9b57, glyph: "{ }" },
  { id: "secure", label: "Secure mail", handle: "Openpages@proton.me", href: "mailto:Openpages@proton.me", tool: "knife" as const, color: 0x7b4fd6, glyph: "PM" },
];

export const stats = [
  { k: "500+", v: "vulnerabilities patched" },
  { k: "10M+", v: "packets analyzed" },
  { k: "99.9%", v: "infra hardened" },
];

export const magnets = ["Next.js", "Three", "Py", "TS", "C#", "Linux", "AI", "Sec"];
