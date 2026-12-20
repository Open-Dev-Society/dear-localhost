import { getSettings, originFor, webUrl } from "./config.js";

const ALARM_NAME = "dl-wire-poll";
const POLL_MINUTES = 15;
const MENU_DISCUSS_ID = "dl-discuss-page";
const NOTIF_PREFIX = "dl-story:";

async function pollWire({ notify = false } = {}) {
  try {
    const settings = await getSettings();
    const origin = originFor(settings);
    const res = await fetch(`${origin}/api/stories?sort=trending&limit=30`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    const stories = Array.isArray(data.stories) ? data.stories : [];
    if (stories.length === 0) return;

    const stored = await chrome.storage.local.get(["seenIds", "unreadHighIds"]);
    const seenIds = new Set(Array.isArray(stored.seenIds) ? stored.seenIds : []);
    const unreadHighIds = new Set(Array.isArray(stored.unreadHighIds) ? stored.unreadHighIds : []);

    const isFirstRun = seenIds.size === 0;
    const newlyHigh = [];

    for (const story of stories) {
      if (!seenIds.has(story.id)) {
        seenIds.add(story.id);
        if (!isFirstRun && story.signalScore >= 86) {
          unreadHighIds.add(story.id);
          newlyHigh.push(story);
        }
      }
    }

    const trimmedSeen = [...seenIds].slice(-180);
    await chrome.storage.local.set({
      seenIds: trimmedSeen,
      unreadHighIds: [...unreadHighIds],
      cachedStories: stories,
      cachedOrigin: origin,
      lastPolledAt: new Date().toISOString(),
    });

    const badgeCount = unreadHighIds.size;
    await chrome.action.setBadgeBackgroundColor({ color: "#d94e28" });
    await chrome.action.setBadgeText({
      text: badgeCount > 0 ? String(Math.min(badgeCount, 99)) : "",
    });

    if (notify && settings.alertsEnabled && newlyHigh.length > 0) {
      const lead = newlyHigh[0];
      chrome.notifications.create(`${NOTIF_PREFIX}${lead.slug}`, {
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: `Signal ${lead.signalScore} · ${lead.sourceName}`,
        message: lead.title,
        priority: 1,
      });
    }
  } catch {
    // Silent retry on next scheduled alarm when offline or local server is stopped.
  }
}

function setupMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_DISCUSS_ID,
      title: "Find or discuss on Dear Localhost",
      contexts: ["page", "link"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupMenus();
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: POLL_MINUTES });
  pollWire({ notify: false });
});

chrome.runtime.onStartup.addListener(() => {
  setupMenus();
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: POLL_MINUTES });
  pollWire({ notify: false });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    pollWire({ notify: true });
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_DISCUSS_ID) return;
  const settings = await getSettings();
  const origin = originFor(settings);
  const targetUrl = info.linkUrl || info.pageUrl || tab?.url || "";
  const query = targetUrl || tab?.title || "";
  try {
    const res = await fetch(`${origin}/api/search?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const data = await res.json();
      const first = (data.items || []).find((item) => !item.isPost && !item.isIssue);
      if (first?.slug) {
        await chrome.tabs.create({ url: webUrl(origin, `/story/${first.slug}#forum`) });
        return;
      }
    }
  } catch {
    // Fall back to forum feed when search lookup fails.
  }
  await chrome.tabs.create({ url: webUrl(origin, "/forum") });
});

chrome.notifications.onClicked.addListener(async (notificationId) => {
  if (!notificationId.startsWith(NOTIF_PREFIX)) return;
  const slug = notificationId.slice(NOTIF_PREFIX.length);
  const settings = await getSettings();
  const origin = originFor(settings);
  await chrome.tabs.create({ url: webUrl(origin, `/story/${slug}`) });
  chrome.notifications.clear(notificationId);
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "clearBadge") {
    chrome.storage.local.set({ unreadHighIds: [] }).then(() => {
      chrome.action.setBadgeText({ text: "" });
      sendResponse({ ok: true });
    });
    return true;
  }
  if (msg?.type === "forcePoll") {
    pollWire({ notify: false }).then(() => sendResponse({ ok: true }));
    return true;
  }
});
