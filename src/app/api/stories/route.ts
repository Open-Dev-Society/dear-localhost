import { requireMember } from "@/lib/member";
import { NextResponse } from "next/server";
import { community } from "@/db/community";
import { getStories } from "@/db/queries";
import { internalError, readJsonBody } from "@/lib/api-utils";
import { getReaderIdFromCookies } from "@/lib/reader";
import { CATEGORIES, CATEGORY_STYLE, SCIENCE_DISCIPLINES, SITE_CONFIG } from "@/lib/constants";
import { extractDomain, isSafeHttpUrl, slugify } from "@/lib/utils";
import type { ScienceDiscipline, StoryCategory } from "@/types";

export const dynamic = "force-dynamic";

const VALID_DISCIPLINE_SET = new Set<string>(SCIENCE_DISCIPLINES.map((d) => d.key));

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") ?? undefined;
    const rawDiscipline = searchParams.get("discipline")?.toLowerCase();
    const discipline =
      rawDiscipline && VALID_DISCIPLINE_SET.has(rawDiscipline)
        ? (rawDiscipline as ScienceDiscipline)
        : undefined;
    const source = searchParams.get("source") ?? undefined;
    const sortParam = searchParams.get("sort");
    const sort =
      sortParam === "latest" || sortParam === "discussed" || sortParam === "signal" || sortParam === "top"
        ? sortParam
        : "trending";
    const query = searchParams.get("q") ?? undefined;
    const rawLimit = Number(searchParams.get("limit"));
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 400) : 350;
    const readerId = await getReaderIdFromCookies();

    const items = await getStories({ category, discipline, source, sort, query, limit, readerId });
    return NextResponse.json({ items, stories: items });
  } catch (err: unknown) {
    return internalError("GET /api/stories", err, "Failed to load threads.");
  }
}

export async function POST(request: Request) {
  try {
    const { member, error } = await requireMember(request);
    if (error) return error;
    const body = await readJsonBody<{
      title?: unknown;
      summary?: unknown;
      sourceUrl?: unknown;
      category?: unknown;
      whyItMatters?: unknown;
      bullCase?: unknown;
      bearCase?: unknown;
      crispyTake?: unknown;
    }>(request);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const title = String(body.title ?? "")
      .trim()
      .slice(0, 180);
    const summary = String(body.summary ?? "")
      .trim()
      .slice(0, 1000);
    const sourceUrl = String(body.sourceUrl ?? "")
      .trim()
      .slice(0, 500);
    const author = member.username;
    const category: StoryCategory = CATEGORIES.includes(body.category as StoryCategory)
      ? (body.category as StoryCategory)
      : "Tech";
    const whyItMatters = (
      String(body.whyItMatters ?? "").trim() ||
      `Shared by a reader in the ${SITE_CONFIG.name} forum.`
    ).slice(0, 300);
    const bullCase = (
      String(body.bullCase ?? "").trim() ||
      "Immediate production value if verified cleanly by early adopters."
    ).slice(0, 300);
    const bearCase = (
      String(body.bearCase ?? "").trim() ||
      "Needs independent benchmarks and sustained operational reliability."
    ).slice(0, 300);

    if (title.length < 8) {
      return NextResponse.json(
        { error: "Headline must be at least 8 characters." },
        { status: 400 },
      );
    }
    if (summary.length < 12) {
      return NextResponse.json({ error: "Add at least 12 characters of detail." }, { status: 400 });
    }
    if (sourceUrl && !isSafeHttpUrl(sourceUrl)) {
      return NextResponse.json(
        { error: "Please provide a valid http:// or https:// link." },
        { status: 400 },
      );
    }

    const bullets = Array.isArray(body.crispyTake)
      ? body.crispyTake
          .map((x: unknown) => String(x).trim().slice(0, 220))
          .filter(Boolean)
          .slice(0, 3)
      : [summary, whyItMatters];

    const db = community();
    const baseSlug = slugify(title).slice(0, 60) || `post-${Date.now()}`;
    const existingSlug = await db
      .selectFrom("stories")
      .select("id")
      .where("slug", "=", baseSlug)
      .executeTakeFirst();
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const now = new Date().toISOString();

    const created = await db
      .insertInto("stories")
      .values({
        slug,
        title,
        summary,
        crispyTakeJson: JSON.stringify(bullets),
        whyItMatters,
        bullCase,
        bearCase,
        signalScore: 80,
        body: `${summary}\n\n${whyItMatters}`,
        category,
        sourceName: "Community",
        memberId: member.id,
        sourceUrl: sourceUrl || "/story/" + slug,
        domain: extractDomain(sourceUrl || SITE_CONFIG.url),
        author,
        readMinutes: 2,
        coverVariant: CATEGORY_STYLE[category].cover,
        isFeatured: 0,
        isBreaking: 1,
        upvotes: 1,
        fireCount: 1,
        mindblownCount: 0,
        bullishCount: 1,
        skepticCount: 0,
        commentCount: 0,
        repoStatsJson: "{}",
        publishedAt: now,
        createdAt: now,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return NextResponse.json(
      {
        story: {
          ...created,
          isBreaking: Boolean(created.isBreaking),
          isFeatured: Boolean(created.isFeatured),
          memberId: undefined,
        },
      },
      { status: 201 },
    );
  } catch (err: unknown) {
    return internalError("POST /api/stories", err, "Failed to publish thread.");
  }
}
