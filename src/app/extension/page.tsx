import Link from "next/link";
import { BellRing, GitBranch, Layers, Radio } from "lucide-react";
import { CommunityHeader } from "@/components/publication/CommunityHeader";
import { ExtensionSetupCard } from "@/components/extension/ExtensionSetupCard";

export const metadata = {
  title: "Browser extension",
  description:
    "Install the Dear Localhost Chrome & Edge extension for Side Panel tech news, Bull/Bear briefs, and page debate matching.",
};

const highlights = [
  {
    icon: Layers,
    title: "Side Panel + Toolbar Popup",
    body: "Pin the wire directly alongside GitHub, arXiv, or documentation—complete with Warm Alabaster and Dark Mode themes.",
  },
  {
    icon: GitBranch,
    title: "Active-Tab Debate Matching",
    body: "Automatically detects when an open GitHub repository, arXiv paper, or tech post already has a Dear Localhost brief and debate.",
  },
  {
    icon: BellRing,
    title: "High-Signal Alerts & Lenses",
    body: "Optional desktop alerts and toolbar badge for Signal 86+ stories, plus 1-click filters for Repos, Papers, and Market Pulse.",
  },
];

export default function ExtensionPage() {
  return (
    <>
      <CommunityHeader title="Browser extension" section="feed">
        <span className="font-mono text-xs text-subtle">Manifest V3 · v1.0.0</span>
        <Link href="/feed" className="archive-link">
          Open Live feed
        </Link>
      </CommunityHeader>

      <div className="shell py-8 lg:py-10 space-y-8">
        <section className="panel p-6 sm:p-8 space-y-6">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-flame">
              <Radio size={13} aria-hidden="true" />
              30-second unpacked setup
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-.04em] text-ink">
              Keep the tech wire docked beside your work.
            </h2>
            <p className="text-[15px] leading-relaxed text-muted">
              Scan Hacker News, GitHub Trending, Hugging Face Papers, Quanta, Phys.org, arXiv, and
              Nature straight from Chrome or Edge without breaking flow.
            </p>
          </div>

          <ExtensionSetupCard />
        </section>

        <section className="grid gap-4 md:grid-cols-3" aria-label="Extension features">
          {highlights.map(({ icon: Icon, title, body }) => (
            <article key={title} className="panel p-5 space-y-2">
              <div className="inline-flex size-9 items-center justify-center rounded-xl bg-flame-soft text-flame">
                <Icon size={18} aria-hidden="true" />
              </div>
              <h3 className="font-serif text-xl font-semibold tracking-[-.025em] text-ink">
                {title}
              </h3>
              <p className="text-sm leading-relaxed text-muted">{body}</p>
            </article>
          ))}
        </section>
      </div>
    </>
  );
}
