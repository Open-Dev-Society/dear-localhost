import {
  CATEGORY_COLOR,
  formatRelative,
  formatSourceStat,
  getSettings,
  originFor,
  saveSettings,
  stripUtm,
  webUrl,
} from "./config.js";

const MODE = document.body.dataset.mode || "popup";
const root = document.getElementById("app");

const LENSES = [
  ["trending", "Trending"],
  ["signal", "High Signal 84+"],
  ["latest", "Latest"],
  ["repos", "Repos"],
  ["papers", "Papers"],
  ["discussed", "Discussed"],
];

const TOPICS = ["All", "AI", "Tech", "Dev", "Science", "Markets", "Startups"];

const PAPER_SOURCES = new Set([
  "Hugging Face Papers",
  "arXiv",
  "Nature",
  "Quanta Magazine",
  "Phys.org",
  "OpenAlex",
]);

const state = {
  settings: { environment: "prod", alertsEnabled: true, theme: "light" },
  stories: [],
  markets: [],
  loading: true,
  refreshing: false,
  error: "",
  lens: "trending",
  topic: "All",
  search: "",
  settingsOpen: false,
  openBriefs: new Set(),
  matchedStory: null,
  activeTab: null,
};

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function applyTheme() {
  document.documentElement.classList.toggle("dark", state.settings.theme === "dark");
}

function filteredStories() {
  let list = state.stories;
  if (state.topic !== "All") {
    list = list.filter((s) => s.category === state.topic);
  }
  if (state.lens === "signal") {
    list = list.filter((s) => s.signalScore >= 84);
  } else if (state.lens === "repos") {
    list = list.filter((s) => s.sourceName === "GitHub Trending" || Boolean(s.repoStats?.stars));
  } else if (state.lens === "papers") {
    list = list.filter((s) => PAPER_SOURCES.has(s.sourceName));
  }
  const q = state.search.trim().toLowerCase();
  if (q) {
    list = list.filter((s) =>
      `${s.title} ${s.summary || ""} ${s.sourceName} ${s.domain || ""} ${s.category}`
        .toLowerCase()
        .includes(q),
    );
  }
  return [...list].sort((a, b) => {
    if (state.lens === "latest") {
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    }
    if (state.lens === "discussed") {
      return (b.commentCount || 0) - (a.commentCount || 0) || (b.upvotes || 0) - (a.upvotes || 0);
    }
    return 0;
  });
}

function matchStoryForTab(tabUrl) {
  const parsed = stripUtm(tabUrl);
  if (!parsed || !["http:", "https:"].includes(parsed.protocol)) return null;
  if (parsed.hostname.includes("dearlocalhost.opendevsociety.org")) return null;

  const cleanHref = `${parsed.origin}${parsed.pathname}`.replace(/\/$/, "").toLowerCase();
  const arxivMatch = parsed.pathname.match(/(\d{4}\.\d{4,5})/);
  const ghMatch =
    parsed.hostname === "github.com" ? parsed.pathname.match(/^\/([^/]+\/[^/]+)/i) : null;

  return (
    state.stories.find((story) => {
      const storyParsed = stripUtm(story.sourceUrl);
      if (storyParsed) {
        const storyClean = `${storyParsed.origin}${storyParsed.pathname}`
          .replace(/\/$/, "")
          .toLowerCase();
        if (storyClean === cleanHref) return true;
      }
      if (arxivMatch && story.repoStats?.paperId === arxivMatch[1]) return true;
      if (ghMatch && story.title.toLowerCase().startsWith(`${ghMatch[1].toLowerCase()}:`)) {
        return true;
      }
      return false;
    }) || null
  );
}

async function detectCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return;
    state.activeTab = { url: tab.url, title: tab.title || "" };
    state.matchedStory = matchStoryForTab(tab.url);
  } catch {
    // Ignore when activeTab is unavailable.
  }
}

async function loadWire({ force = false } = {}) {
  state.error = "";
  if (force) state.refreshing = true;
  render();

  const origin = originFor(state.settings);
  try {
    if (!force) {
      const cached = await chrome.storage.local.get(["cachedStories", "cachedOrigin", "cachedMarkets"]);
      if (cached.cachedOrigin === origin && Array.isArray(cached.cachedStories) && cached.cachedStories.length) {
        state.stories = cached.cachedStories;
        state.markets = Array.isArray(cached.cachedMarkets) ? cached.cachedMarkets : [];
        state.loading = false;
        state.matchedStory = state.activeTab ? matchStoryForTab(state.activeTab.url) : null;
        render();
      }
    }

    const [storiesRes, marketsRes] = await Promise.all([
      fetch(`${origin}/api/stories?sort=trending&limit=140`, { cache: "no-store" }),
      fetch(`${origin}/api/markets`, { cache: "no-store" }),
    ]);

    if (!storiesRes.ok) throw new Error(`HTTP ${storiesRes.status}`);
    const storiesData = await storiesRes.json();
    const stories = Array.isArray(storiesData.stories) ? storiesData.stories : [];
    const marketsData = marketsRes.ok ? await marketsRes.json() : { markets: [] };
    const markets = Array.isArray(marketsData.markets) ? marketsData.markets : [];

    state.stories = stories;
    state.markets = markets;
    state.loading = false;
    state.refreshing = false;
    state.matchedStory = state.activeTab ? matchStoryForTab(state.activeTab.url) : null;

    await chrome.storage.local.set({
      cachedStories: stories,
      cachedMarkets: markets,
      cachedOrigin: origin,
    });
  } catch {
    state.loading = false;
    state.refreshing = false;
    if (state.stories.length === 0) {
      state.error =
        state.settings.environment === "local"
          ? "Local server at http://localhost:3000 is unreachable. Start it or switch to Production in Settings."
          : "Could not reach Dear Localhost. Check your connection and try Refresh.";
    }
  }
  render();
}

function renderHeader(origin) {
  const countText = state.stories.length ? `${state.stories.length} live` : "Connecting…";
  const sidePanelBtn =
    MODE === "popup"
      ? `<button type="button" class="icon-btn" id="btn-sidepanel" title="Pin to Chrome Side Panel" aria-label="Open Side Panel">
           <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/></svg>
           <span>Panel</span>
         </button>`
      : "";

  return `
    <header class="topbar">
      <a class="brand" href="${esc(webUrl(origin, "/feed"))}" target="_blank" rel="noopener noreferrer">
        <img src="icons/icon48.png" alt="Dear Localhost" />
        <div>
          <div class="brand-title">The tech wire<span>.</span></div>
          <div class="brand-sub">
            <span class="live-dot" aria-hidden="true"></span>
            <span>${esc(countText)}</span>
            ${state.settings.environment === "local" ? `<span>· local</span>` : ""}
          </div>
        </div>
      </a>
      <div class="icon-actions">
        ${sidePanelBtn}
        <button type="button" class="icon-btn" id="btn-refresh" title="Refresh wire" aria-label="Refresh wire">
          <svg width="14" height="14" class="${state.refreshing ? "spin" : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>
        </button>
        <button type="button" class="icon-btn" id="btn-theme" title="Toggle light or dark mode" aria-label="Toggle theme">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
        </button>
        <button type="button" class="icon-btn ${state.settingsOpen ? "active" : ""}" id="btn-settings" title="Settings" aria-label="Settings">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
        </button>
      </div>
    </header>
  `;
}

function renderSettingsDrawer() {
  return `
    <section class="settings-drawer" ${state.settingsOpen ? "" : "hidden"}>
      <div class="settings-row">
        <span>Data source</span>
        <div class="seg" role="group" aria-label="Environment">
          <button type="button" data-env="prod" aria-pressed="${state.settings.environment === "prod"}">Production</button>
          <button type="button" data-env="local" aria-pressed="${state.settings.environment === "local"}">localhost:3000</button>
        </div>
      </div>
      <div class="settings-row">
        <span>Signal 86+ desktop alerts</span>
        <div class="seg" role="group" aria-label="Alerts">
          <button type="button" data-alerts="true" aria-pressed="${Boolean(state.settings.alertsEnabled)}">On</button>
          <button type="button" data-alerts="false" aria-pressed="${!state.settings.alertsEnabled}">Off</button>
        </div>
      </div>
    </section>
  `;
}

function renderPageMatch(origin) {
  if (state.matchedStory) {
    const s = state.matchedStory;
    return `
      <div class="page-match">
        <div style="min-width:0">
          <div class="page-match-kicker">Discussed on Dear Localhost · ${esc(s.commentCount || 0)} replies</div>
          <div class="page-match-title">${esc(s.title)}</div>
        </div>
        <a class="page-match-btn" href="${esc(webUrl(origin, `/story/${s.slug}#forum`))}" target="_blank" rel="noopener noreferrer">Open debate →</a>
      </div>
    `;
  }
  const tab = state.activeTab;
  if (tab && /^https?:\/\//i.test(tab.url) && !tab.url.includes("dearlocalhost.opendevsociety.org")) {
    return `
      <div class="page-match" style="border-left-color:var(--subtle)">
        <div style="min-width:0">
          <div class="page-match-kicker" style="color:var(--muted)">Reading an interesting link?</div>
          <div class="page-match-title">${esc(tab.title || tab.url)}</div>
        </div>
        <a class="page-match-btn" href="${esc(webUrl(origin, "/forum"))}" target="_blank" rel="noopener noreferrer">Share thread →</a>
      </div>
    `;
  }
  return "";
}

function renderMarkets(origin) {
  if (!state.markets.length) return "";
  return `
    <div class="market-strip" aria-label="Market pulse">
      ${state.markets
        .slice(0, 6)
        .map((m) => {
          const pct = Number(m.changePct || 0);
          const up = pct >= 0;
          const price =
            m.price >= 1000
              ? `$${Math.round(m.price).toLocaleString("en-US")}`
              : `$${Number(m.price).toFixed(2)}`;
          return `
            <a class="quote-pill" href="${esc(webUrl(origin, "/markets"))}" target="_blank" rel="noopener noreferrer">
              <strong>${esc(m.symbol)}</strong>
              <span>${esc(price)}</span>
              <span class="${up ? "quote-up" : "quote-down"}">${up ? "+" : ""}${pct.toFixed(1)}%</span>
            </a>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderStories(origin) {
  if (state.loading) {
    return `<div class="empty-state"><strong>Syncing the tech wire…</strong><span>Fetching Hacker News, GitHub, arXiv, Quanta, and Nature.</span></div>`;
  }
  if (state.error) {
    return `<div class="empty-state"><strong>Unable to load wire</strong><span>${esc(state.error)}</span></div>`;
  }
  const items = filteredStories();
  if (!items.length) {
    return `<div class="empty-state"><strong>No matching stories</strong><span>Try clearing your search or topic filter.</span></div>`;
  }

  return items
    .slice(0, 40)
    .map((story, idx) => {
      const accent = CATEGORY_COLOR[story.category] || "#d94e28";
      const briefOpen = state.openBriefs.has(story.id);
      const stat = formatSourceStat(story);
      const storyLink = webUrl(origin, `/story/${story.slug}`);
      const repoTitle =
        story.sourceName === "GitHub Trending" && story.title.includes(": ")
          ? story.title.split(": ")[0]
          : story.title;
      return `
        <article class="story-card" style="border-left-color:${esc(accent)}">
          <div class="story-meta">
            <span class="rank">#${String(idx + 1).padStart(2, "0")}</span>
            <span>${esc(story.sourceName)}</span>
            <span>·</span>
            <span>${esc(formatRelative(story.publishedAt))}</span>
            <span class="cat-badge" style="color:${esc(accent)}">${esc(story.category)}</span>
            ${story.signalScore >= 84 ? `<span class="signal-badge">⚡ ${esc(story.signalScore)}</span>` : ""}
          </div>
          <a class="story-title" href="${esc(storyLink)}" target="_blank" rel="noopener noreferrer">
            ${esc(repoTitle)}
          </a>
          ${stat ? `<div class="story-stat">${esc(stat)} · ${esc(story.readMinutes || 3)}m read</div>` : ""}
          <div class="story-actions">
            <div class="story-action-group">
              <span>▲ ${esc(story.upvotes || 0)}</span>
              <span>💬 ${esc(story.commentCount || 0)}</span>
              <button type="button" data-brief-id="${esc(story.id)}">${briefOpen ? "Hide brief" : "Brief ▾"}</button>
            </div>
            <a href="${esc(storyLink)}" target="_blank" rel="noopener noreferrer" style="font-weight:600;color:var(--accent)">
              Read &amp; debate →
            </a>
          </div>
          ${
            briefOpen
              ? `<div class="brief-box">
                   ${story.whyItMatters ? `<div><span class="brief-label brief-signal">Why it matters</span><div>${esc(story.whyItMatters)}</div></div>` : ""}
                   <div><span class="brief-label brief-bull">Bull case</span><div>${esc(story.bullCase || "")}</div></div>
                   <div><span class="brief-label brief-bear">Bear case</span><div>${esc(story.bearCase || "")}</div></div>
                 </div>`
              : ""
          }
        </article>
      `;
    })
    .join("");
}

function render() {
  applyTheme();
  const origin = originFor(state.settings);
  const activeSearchVal = state.search;
  const searchFocused = document.activeElement?.id === "wire-search";
  const selectionStart = searchFocused ? document.activeElement.selectionStart : null;

  root.innerHTML = `
    ${renderHeader(origin)}
    ${renderSettingsDrawer()}
    ${renderPageMatch(origin)}
    ${renderMarkets(origin)}
    <div class="controls">
      <input id="wire-search" class="search-input" type="search" placeholder="Filter headlines, repos, or domains…" value="${esc(activeSearchVal)}" aria-label="Search stories" />
      <div class="chip-row" role="group" aria-label="Lenses">
        ${LENSES.map(
          ([key, label]) =>
            `<button type="button" class="chip lens" data-lens="${esc(key)}" aria-pressed="${state.lens === key}">${esc(label)}</button>`,
        ).join("")}
      </div>
      <div class="chip-row" role="group" aria-label="Topics">
        ${TOPICS.map(
          (t) =>
            `<button type="button" class="chip" data-topic="${esc(t)}" aria-pressed="${state.topic === t}">${esc(t)}</button>`,
        ).join("")}
      </div>
    </div>
    <main class="feed-list">
      ${renderStories(origin)}
    </main>
    <footer class="footer-bar">
      <a class="cta" href="${esc(webUrl(origin, "/newsletter"))}" target="_blank" rel="noopener noreferrer">Get The Friday Merge →</a>
      <a href="${esc(webUrl(origin, "/feed"))}" target="_blank" rel="noopener noreferrer">Open full site →</a>
    </footer>
  `;

  if (searchFocused) {
    const input = document.getElementById("wire-search");
    if (input) {
      input.focus();
      if (selectionStart !== null) input.setSelectionRange(selectionStart, selectionStart);
    }
  }

  bindEvents();
}

function bindEvents() {
  document.getElementById("btn-refresh")?.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "forcePoll" }).catch(() => {});
    loadWire({ force: true });
  });

  document.getElementById("btn-theme")?.addEventListener("click", async () => {
    const nextTheme = state.settings.theme === "dark" ? "light" : "dark";
    state.settings = await saveSettings({ theme: nextTheme });
    render();
  });

  document.getElementById("btn-settings")?.addEventListener("click", () => {
    state.settingsOpen = !state.settingsOpen;
    render();
  });

  document.getElementById("btn-sidepanel")?.addEventListener("click", async () => {
    try {
      const win = await chrome.windows.getCurrent();
      if (chrome.sidePanel?.open && win?.id) {
        await chrome.sidePanel.open({ windowId: win.id });
        window.close();
      }
    } catch {
      // Fallback safely if sidePanel permission unavailable.
    }
  });

  document.getElementById("wire-search")?.addEventListener("input", (e) => {
    state.search = e.target.value;
    render();
  });

  root.querySelectorAll("[data-lens]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lens = btn.dataset.lens;
      render();
    });
  });

  root.querySelectorAll("[data-topic]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.topic = btn.dataset.topic;
      render();
    });
  });

  root.querySelectorAll("[data-brief-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.briefId);
      if (state.openBriefs.has(id)) state.openBriefs.delete(id);
      else state.openBriefs.add(id);
      render();
    });
  });

  root.querySelectorAll("[data-env]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.settings = await saveSettings({ environment: btn.dataset.env });
      state.stories = [];
      state.loading = true;
      loadWire({ force: true });
    });
  });

  root.querySelectorAll("[data-alerts]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.settings = await saveSettings({ alertsEnabled: btn.dataset.alerts === "true" });
      render();
    });
  });
}

async function init() {
  state.settings = await getSettings();
  chrome.runtime.sendMessage({ type: "clearBadge" }).catch(() => {});
  await detectCurrentTab();
  await loadWire();
}

init();
