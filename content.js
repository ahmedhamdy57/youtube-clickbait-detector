// Finds video titles on YouTube pages and shows a clickbait badge under each.
const TITLE_SELECTORS = [
  "#video-title",                              // classic layout (home, search, sidebar)
  "a.yt-lockup-metadata-view-model__title",    // newer "lockup" layout
  "h1.ytd-watch-metadata",                     // title on the watch page
].join(",");

const BATCH_SIZE = 50;
const RETRY_AFTER_MS = 10000;
let retryAt = 0;

function getTitle(el) {
  return (el.textContent || "").replace(/\s+/g, " ").trim();
}

function getBadge(el) {
  const next = el.nextElementSibling;
  return next && next.classList.contains("cb-badge") ? next : null;
}

function render(el, title, score) {
  if (getTitle(el) !== title) return; // YouTube reused this element for another video
  const pct = Math.round(score * 100);

  let badge = getBadge(el);
  if (!badge) {
    badge = document.createElement("span");
    el.after(badge);
  }
  badge.dataset.title = title;
  badge.textContent = pct + "% clickbait";
  badge.className = "cb-badge " + (pct >= 70 ? "cb-high" : pct >= 40 ? "cb-mid" : "cb-low");
}

async function scoreBatch(items) {
  items.forEach(({ el, title }) => (el.dataset.cbPending = title));
  try {
    const res = await browser.runtime.sendMessage({
      type: "predict",
      titles: items.map((i) => i.title),
    });
    if (!res || res.error) throw new Error(res ? res.error : "no response");
    items.forEach(({ el, title }, i) => render(el, title, res.scores[i]));
  } catch (err) {
    console.warn("[clickbait] API unavailable:", err);
    retryAt = Date.now() + RETRY_AFTER_MS;
  } finally {
    items.forEach(({ el }) => delete el.dataset.cbPending);
  }
}

function scan() {
  if (Date.now() < retryAt) return;

  const pending = [];
  for (const el of document.querySelectorAll(TITLE_SELECTORS)) {
    const title = getTitle(el);
    if (!title) continue;
    if (el.dataset.cbPending === title) continue;
    const badge = getBadge(el);
    if (badge && badge.dataset.title === title) continue;
    pending.push({ el, title });
  }

  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    scoreBatch(pending.slice(i, i + BATCH_SIZE));
  }
}

// YouTube is a single-page app: watch for new/changed titles.
let timer = null;
new MutationObserver(() => {
  clearTimeout(timer);
  timer = setTimeout(scan, 300);
}).observe(document.body, { childList: true, subtree: true, characterData: true });

scan();
