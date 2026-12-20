export const PROD_ORIGIN = "https://dearlocalhost.opendevsociety.org";
export const LOCAL_ORIGIN = "http://localhost:3000";

export const DEFAULT_SETTINGS = {
  environment: "prod",
  alertsEnabled: true,
  theme: "light",
};

export const CATEGORY_COLOR = {
  AI: "#6d42d9",
  Tech: "#2563eb",
  Markets: "#059669",
  Startups: "#d97706",
  Dev: "#0d9488",
  Science: "#c026d3",
};

export async function getSettings() {
  const stored = await chrome.storage.local.get(["settings"]);
  return { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
}

export async function saveSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ settings: next });
  return next;
}

export function originFor(settings) {
  return settings?.environment === "local" ? LOCAL_ORIGIN : PROD_ORIGIN;
}

export function webUrl(origin, path) {
  const base = origin.replace(/\/$/, "");
  const sep = path.includes("?") ? "&" : "?";
  return `${base}${path}${sep}utm_source=extension`;
}

export function formatRelative(iso) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "now";
  const mins = Math.max(1, Math.floor((Date.now() - t) / 60000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function formatSourceStat(story) {
  const stats = story.repoStats;
  if (stats?.stars) {
    const k = stats.stars >= 1000 ? `${(stats.stars / 1000).toFixed(1)}k` : String(stats.stars);
    return `★ ${k}${stats.language ? ` · ${stats.language}` : ""}`;
  }
  if (stats?.hnScore) return `${stats.hnScore} HN pts`;
  if (stats?.lobstersScore) return `${stats.lobstersScore} Lobsters pts`;
  if (stats?.paperId) return `${stats.hfUpvotes ? `▲ ${stats.hfUpvotes} · ` : ""}arXiv:${stats.paperId}`;
  if (typeof stats?.citedByCount === "number" && stats.citedByCount > 0) {
    return `${stats.citedByCount.toLocaleString("en-US")} cites`;
  }
  if (stats?.devReactions) return `${stats.devReactions} reactions`;
  return story.domain || null;
}

export function stripUtm(url) {
  try {
    const parsed = new URL(url);
    ["utm_source", "utm_medium", "utm_campaign", "ref"].forEach((k) => parsed.searchParams.delete(k));
    return parsed;
  } catch {
    return null;
  }
}
