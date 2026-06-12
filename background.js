// Background service worker: shows Chrome's native badge as a green dot in the
// bottom-right corner of the toolbar icon whenever Reveal is ON. State lives in
// chrome.storage.local.on.

const ON_COLOR = "#1ea24a";

function setBadge(on) {
  try {
    // A space on a green background = a clean green pill, no blue showing.
    chrome.action.setBadgeText({ text: on ? " " : "" });
    chrome.action.setBadgeBackgroundColor({ color: ON_COLOR });
    if (chrome.action.setBadgeTextColor) {
      chrome.action.setBadgeTextColor({ color: ON_COLOR });
    }
  } catch (_) {}
}

function refresh() {
  try { chrome.storage.local.get("on", (r) => setBadge(!!(r && r.on))); }
  catch (_) {}
}

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.on) setBadge(!!ch.on.newValue);
});
chrome.runtime.onInstalled.addListener(refresh);
chrome.runtime.onStartup.addListener(refresh);
refresh();
