// The background script talks to the local Python API.
// (Content scripts on https://youtube.com can't call http://127.0.0.1 directly.)
const API_URL = "http://127.0.0.1:8000/predict";
const cache = new Map(); // title -> score

async function predict(titles) {
  const missing = [...new Set(titles)].filter((t) => !cache.has(t));

  if (missing.length > 0) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titles: missing }),
    });
    if (!res.ok) throw new Error("API returned " + res.status);
    const { scores } = await res.json();
    missing.forEach((t, i) => cache.set(t, scores[i]));
  }

  return titles.map((t) => cache.get(t));
}

browser.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.type !== "predict") return;
  return predict(msg.titles)
    .then((scores) => ({ scores }))
    .catch((err) => ({ error: String(err) }));
});
