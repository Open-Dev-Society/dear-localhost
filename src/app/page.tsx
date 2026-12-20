import { ArrowRight } from "lucide-react";
import { getFeedHeadlines, getLastSyncInfo, getStories } from "@/db/queries";
import { Letterhead, RecentArticles } from "@/components/publication/Publication";
import { IssuePreview } from "@/components/publication/IssuePreview";
import { BetweenIssues } from "@/components/publication/BetweenIssues";
import { LiveFeedPrompt } from "@/components/publication/LiveFeedPrompt";
import Image from "next/image";
import Link from "next/link";
import { SignupForm } from "@/components/publication/Newsletter";
import { SITE_CONFIG } from "@/lib/constants";
import { issuePath } from "@/lib/editions";

export const dynamic = "force-dynamic";

import { published } from "@/lib/press/editorial";
export default async function HomePage() {
  const [{ editions, posts }, [thread], headlines, syncInfo] = await Promise.all([
    published(),
    getStories({ sort: "discussed", limit: 1 }),
    getFeedHeadlines(),
    getLastSyncInfo(),
  ]);

  return (
    <>
      <Letterhead latest={editions[0]} />
      <IssuePreview issue={editions[0]} />
      <RecentArticles items={posts} />
      <div className="shell">
        <BetweenIssues
          initialHeadlines={headlines}
          thread={
            thread?.commentCount
              ? {
                  slug: thread.slug,
                  title: thread.title,
                  commentCount: thread.commentCount,
                }
              : null
          }
        />
      </div>
      <section className="closing-letter" aria-labelledby="closing-title">
        <div className="shell">
          <div className="closing-copy">
            <p className="byline">
              <span aria-hidden="true" />
              {SITE_CONFIG.newsletterName}
            </p>
            <h2 id="closing-title">
              See you on <em>Friday.</em>
            </h2>
            <p>
              Catch up on the releases that matter, the engineering behind them and what they change
              for your work. Free every Friday.
            </p>
            <SignupForm />
            <div className="closing-links">
              <Link href={issuePath(editions[0])}>
                Read {editions[0].sample ? "a sample" : "the latest"} issue&nbsp;<ArrowRight aria-hidden="true" size={16} className="inline-block shrink-0 align-[-0.15em]" />
              </Link>
              <span aria-hidden="true">·</span>
              <span>Unsubscribe anytime</span>
            </div>
          </div>
          <Image src="/dispatch/airmail.svg" width={530} height={336} alt="" />
        </div>
      </section>
      <LiveFeedPrompt
        storyCount={syncInfo.totalStories}
        topHeadline={headlines[0] ?? null}
      />
    </>
  );
}
