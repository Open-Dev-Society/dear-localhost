import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function CommunityHeader({
  title,
  description,
  children,
  aside,
  section,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  aside?: ReactNode;
  section?: "feed" | "forum";
}) {
  return (
    <header
      className={cn(
        section ? "community-header section-masthead" : "community-header",
        aside && "has-wire",
      )}
    >
      <div className="shell">
        <div className="min-w-0 flex-1">
          <h1>
            {title}
            <span>.</span>
          </h1>
          {(description || section) && (
            <p className="desk-description">
              {description ??
                (section === "feed"
                  ? "Tech news, research, and open-source releases."
                  : "Ask a question, share a project, or help a fellow developer.")}
            </p>
          )}
          <div className="community-controls">{children}</div>
        </div>
        {aside ? (
          aside
        ) : (
          <Image
            priority
            src={section ? "/dispatch/" + section + "-bay.svg" : "/dispatch/bay.svg"}
            alt=""
            width={540}
            height={160}
          />
        )}
      </div>
    </header>
  );
}
