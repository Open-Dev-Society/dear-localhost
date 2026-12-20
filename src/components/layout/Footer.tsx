import Link from "next/link";
import { ArrowUp, ArrowUpRight, Rss } from "lucide-react";
import { SITE_CONFIG } from "@/lib/constants";
import { ThemeToggle } from "./ThemeToggle";
import { Brand } from "./Brand";

const groups = [
  {
    title: "Publication",
    links: [
      ["Newsletter", "/newsletter"],
      ["Archive", "/blog"],
      ["Sponsor us", "/sponsor"],
    ],
  },
  {
    title: "Community",
    links: [
      ["Live feed", "/feed"],
      ["Forum", "/forum"],
      ["Saved", "/saved"],
    ],
  },
  {
    title: "Resources",
    links: [
      ["Agent API", "/agents"],
      ["Browser extension", "/extension"],
      ["Markets", "/markets"],
      ["OpenStock", SITE_CONFIG.openStockUrl],
    ],
  },
] as const;

export function Footer() {
  return (
    <footer className="page-footer">
      <div className="shell">
        <div className="footer-main">
          <div className="footer-about">
            <Brand />
            <p>Weekly tech analysis and engineering stories from Open Dev Society.</p>
          </div>
          <nav aria-label="Footer">
            {groups.map(({ title, links }) => (
              <div key={title}>
                <h2>{title}</h2>
                {links.map(([label, href]) =>
                  href.startsWith("https://") ? (
                    <a key={href} href={href}>
                      {label} <ArrowUpRight aria-hidden="true" size={14} />
                    </a>
                  ) : (
                    <Link key={href} href={href}>
                      {label}
                    </Link>
                  ),
                )}
              </div>
            ))}
          </nav>
        </div>
        <div className="footer-base">
          <span>© {new Date().getUTCFullYear()} Open Dev Society</span>
          <ThemeToggle />
          <a href="/feed.xml">
            <Rss size={14} aria-hidden="true" /> RSS feed
          </a>
          <a href="#top">
            Back to top <ArrowUp size={15} aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}
