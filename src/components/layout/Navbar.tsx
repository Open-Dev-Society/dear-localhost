"use client";
import { rememberCampaign } from "@/lib/acquisition";
import { useMember } from "@/components/auth/MemberProvider";
import { SITE_CONFIG } from "@/lib/constants";

import { useCallback, useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Loader2, Search, X } from "lucide-react";
import { ProfileDropdown } from "./ProfileDropdown";
import { Mark } from "../feed/Marks";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";
import { CommandPalette } from "./CommandPalette";
import { PostModal } from "./PostModal";
import { Dialog } from "./Dialog";
import { NewsletterCard } from "../publication/Newsletter";

const sections = [
  ["/", "Home"],
  ["/newsletter", "Newsletter"],
  ["/blog", "Archive"],
  ["/feed", "Live feed"],
  ["/forum", "Forum"],
  ["/sponsor", "Sponsor"],
] as const;

function NavLinkContent({
  href,
  label,
  onPendingChange,
}: {
  href: string;
  label: string;
  onPendingChange: (href: string, pending: boolean) => void;
}) {
  const { pending } = useLinkStatus();
  useEffect(() => {
    onPendingChange(href, pending);
  }, [href, pending, onPendingChange]);

  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{label}</span>
      {pending && <Loader2 size={12} className="animate-spin text-flame shrink-0" aria-hidden="true" />}
    </span>
  );
}

function AgentStrip() {
  return (
    <Link href="/agents" className="agent-strip">
      <span>Connect your agent</span>
      <span className="agent-logos" aria-hidden="true">
        <span>
          <Mark name="openai" className="text-black" />
        </span>
        <span>
          <Mark name="claude" className="text-[#cd6042]" />
        </span>
        <span>
          <Mark
            name="googlegemini"
            className="bg-gradient-to-tr from-[#e4496a] via-[#9464e1] to-[#287aff]"
          />
        </span>
        <span>
          <Mark name="githubcopilot" className="text-[#24292f]" />
        </span>
      </span>
      <ArrowRight aria-hidden="true" size={16} strokeWidth={2.2} />
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();

  const [storySection, setStorySection] = useState<string>();
  const [dialog, setDialog] = useState<"search" | "post" | "subscribe" | "profile" | null>(null);
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);
  const { username: user, requireLogin } = useMember();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]") || dialog === "search")
          setDialog(dialog === "search" ? null : "search");
      }
    };
    function compose() {
      if (requireLogin("#new-post")) setDialog("post");
    }
    window.addEventListener("openforum:compose", compose);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("openforum:compose", compose);
      window.removeEventListener("keydown", onKey);
    };
  }, [dialog, requireLogin]);

  useEffect(() => {
    setDialog(null);
    setNavigatingTo(null);
    // News and community threads share a URL pattern. Use the reader's back destination.
    setStorySection(
      pathname.startsWith("/story/")
        ? document.querySelector<HTMLElement>("[data-story-section]")?.dataset.storySection
        : undefined,
    );
    const visit = new URLSearchParams(location.search);
    const referral = visit.get("ref");
    if (referral && /^[a-f0-9]{24}$/.test(referral)) {
      try {
        if (!sessionStorage.getItem("dispatch:referral")) {
          sessionStorage.setItem("dispatch:referral", referral);
        }
      } catch {}
    }
    rememberCampaign(visit);
  }, [pathname]);

  useEffect(() => {
    if (user && location.hash === "#new-post") {
      history.replaceState(null, "", location.pathname + location.search);
      setDialog("post");
    }
  }, [user, pathname]);

  useEffect(() => {
    if (!user && dialog === "profile") setDialog(null);
  }, [user, dialog]);

  useEffect(() => {
    if (!navigatingTo) return;
    const timer = setTimeout(() => setNavigatingTo(null), 8000);
    return () => clearTimeout(timer);
  }, [navigatingTo]);

  const handlePendingChange = useCallback((href: string, pending: boolean) => {
    setNavigatingTo((prev) => (pending ? href : prev === href ? null : prev));
  }, []);

  function navigation() {
    return sections.map(([href, label]) => {
      const current =
        pathname === href ||
        (href !== "/" && pathname.startsWith(href + "/")) ||
        (pathname.startsWith("/story/") && href === storySection);
      return (
        <Link
          href={href}
          key={href}
          aria-current={current ? "page" : undefined}
          className={navigatingTo === href && pathname !== href ? "text-flame" : undefined}
          onClick={() => {
            if (href === "/" && pathname === "/") {
              window.scrollTo({ top: 0 });
            } else if (href !== pathname) {
              setNavigatingTo(href);
            }
          }}
        >
          <NavLinkContent href={href} label={label} onPendingChange={handlePendingChange} />
        </Link>
      );
    });
  }

  return (
    <>
      {!["/agents", "/login", "/unsubscribe"].includes(pathname) && <AgentStrip />}
      <header className="masthead">
        {navigatingTo && (
          <div className="nav-progress-track" aria-hidden="true">
            <div className="nav-progress-bar" />
          </div>
        )}
        <div className="shell topbar">
          <Brand />
          <nav aria-label="Primary" className="primary-nav">
            {navigation()}
          </nav>
          <div className="nav-actions">
            <button
              aria-label={`Search ${SITE_CONFIG.name}`}
              className="icon-btn"
              onClick={() => setDialog("search")}
            >
              <Search size={19} />
            </button>
            <ThemeToggle compact />
            <button className="nav-subscribe" onClick={() => setDialog("subscribe")}>
              Subscribe
            </button>
            {user ? (
              <ProfileDropdown
                user={user}
                open={dialog === "profile"}
                onToggle={() => setDialog(dialog === "profile" ? null : "profile")}
                onClose={() => setDialog((current) => (current === "profile" ? null : current))}
                onPost={() => setDialog("post")}
              />
            ) : (
              <Link
                className="nav-login"
                href={
                  ["/", "/preferences", "/unsubscribe", "/login"].includes(pathname)
                    ? "/login"
                    : "/login?next=" + encodeURIComponent(pathname)
                }
              >
                Log in
              </Link>
            )}
          </div>
        </div>
      </header>
      <CommandPalette isOpen={dialog === "search"} onClose={() => setDialog(null)} />
      <PostModal
        isOpen={dialog === "post"}
        onClose={() => setDialog(null)}
        onCreated={() => {
          window.dispatchEvent(new CustomEvent("openforum:feed-updated"));
          router.refresh();
        }}
      />
      {dialog === "subscribe" && (
        <Dialog
          label={`Subscribe to ${SITE_CONFIG.newsletterName}`}
          onClose={() => setDialog(null)}
        >
          <div className="subscribe-dialog">
            <button
              className="icon-btn absolute end-3 top-3"
              onClick={() => setDialog(null)}
              aria-label="Close"
            >
              <X size={19} />
            </button>
            <NewsletterCard onSponsor={() => setDialog(null)} />
          </div>
        </Dialog>
      )}
    </>
  );
}
