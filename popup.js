// Popup: toggle reveal, show page context, settings, and support/feedback links.

// ---- configurable links ----------------------------------------------------
const BEER_URL  = "https://ko-fi.com/emotiveimpact";          // tip jar ("" hides it)
// Report-an-issue destination — GitHub issues.
const ISSUE_URL = "https://github.com/EmotiveImpact/reveal-saved-images/issues/new";
const RATE_URL  = "";   // Chrome Web Store review URL once published ("" hides Rate)

// Where "Open my saved list" sends you.
const SAVED_LIST_URL = "https://www.google.com/interests/saved";

// ---- elements --------------------------------------------------------------
const toggleBtn = document.getElementById("toggle");
const openBtn   = document.getElementById("open");
const statusEl  = document.getElementById("status");
const statusCard = document.getElementById("statuscard");

const cbAuto    = document.getElementById("set-auto");
const cbHide    = document.getElementById("set-hidedead");
const cbSupport = document.getElementById("set-support");

// views + navigation
const viewMain     = document.getElementById("view-main");
const viewSettings = document.getElementById("view-settings");
const gearBtn      = document.getElementById("gear");
const backBtn      = document.getElementById("back");

function showSettings(show) {
  viewMain.classList.toggle("hidden", show);
  viewSettings.classList.toggle("hidden", !show);
}
if (gearBtn) gearBtn.addEventListener("click", () => showSettings(true));
if (backBtn) backBtn.addEventListener("click", () => showSettings(false));

// tip jar
const beer = document.getElementById("beer");
const tipwrap = document.getElementById("tipwrap");
if (BEER_URL && beer) beer.href = BEER_URL;
else if (tipwrap) tipwrap.style.display = "none";

// footer links + version
let appVersion = "";
try { appVersion = chrome.runtime.getManifest().version; } catch (_) {}
["version", "version2"].forEach((id) => {
  const el = document.getElementById(id);
  if (el && appVersion) el.textContent = "v" + appVersion;
});

const issueHref = ISSUE_URL + (ISSUE_URL.startsWith("mailto:") ? encodeURIComponent(appVersion) : "");
["issue", "issue2"].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.href = issueHref;
  if (ISSUE_URL.startsWith("mailto:")) el.removeAttribute("target"); // mailto shouldn't open a blank tab
});

// ---- state -----------------------------------------------------------------
function setStatus(on) {
  if (statusEl) statusEl.textContent = on ? "Reveal is on" : "Reveal is off";
  if (statusCard) statusCard.classList.toggle("on", on);
  toggleBtn.textContent = on ? "Turn off" : "Turn on";
  // When ON, the loud action would be "turn off" (negative) — keep it subtle.
  // When OFF, make "Turn on" the prominent primary action.
  toggleBtn.classList.toggle("primary", !on);
  toggleBtn.classList.toggle("subtle", on);
}

function setContext(supported) {
  // The toolbar icon's green dot now shows ON/OFF status; in the popup we only
  // surface the "Open my saved list" shortcut when you're not on a saved page.
  openBtn.style.display = supported ? "none" : "block";
}

function setSettingsUI(s) {
  s = s || {};
  if (cbAuto) cbAuto.checked = s.autoReveal !== false;     // default ON
  if (cbHide) cbHide.checked = s.hideDead !== false;       // default ON
  if (cbSupport) cbSupport.checked = s.supportHidden !== true; // checked = show
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

const diagnostics = document.createElement("p");
diagnostics.className = "statussub";
statusCard.after(diagnostics);

async function refresh() {
  // Settings + on/off come from storage (the source of truth) so the popup is
  // correct on ANY tab, even before we know if the page is supported.
  let stored = {};
  try { stored = await chrome.storage.local.get(["on", "autoReveal", "hideDead", "supportHidden"]); }
  catch (_) {}
  setSettingsUI(stored);
  setStatus(!!stored.on);

  // Support / live status: determined by whether the content script answers
  // (it only runs on matched pages), so no tabs/host permission is needed.
  let tab;
  try { tab = await activeTab(); } catch (_) {}
  try {
    if (tab && tab.id != null) {
      const res = await chrome.tabs.sendMessage(tab.id, { type: "status" });
      if (res && typeof res.on === "boolean") {
        setContext(true);
        setStatus(res.on);
        diagnostics.textContent = res.sources === undefined ? "Reload this page to update Reveal." :
          res.on ? `Sources ${res.sources} · Loaded ${res.loaded} · Failed ${res.failed}` : "Connected to this page";

        if (res.settings) setSettingsUI(res.settings);
        return;
      }
    }
  } catch (_) { /* no content script on this tab → unsupported */ }

  setContext(false);
  diagnostics.textContent = "Inactive here. Open Google Saved or refresh your list.";
}

// ---- actions ---------------------------------------------------------------
toggleBtn.addEventListener("click", async () => {
  let tab;
  try { tab = await activeTab(); } catch (_) {}
  if (tab && tab.id != null) {
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: "toggle" });
      if (res && typeof res.on === "boolean") { await refresh(); return; }
    } catch (_) { /* fall through to stored-flag flip */ }
  }
  // No content script here — flip the stored flag so it applies on next load.
  const { on } = await chrome.storage.local.get("on");
  await chrome.storage.local.set({ on: !on });
  await refresh();
});

openBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: SAVED_LIST_URL });
});

// ---- settings --------------------------------------------------------------
async function pushSetting(patch) {
  // Persist, and tell the active tab to apply live if it's running.
  await chrome.storage.local.set(patch);
  try {
    const tab = await activeTab();
    if (tab && tab.id != null) {
      await chrome.tabs.sendMessage(tab.id, { type: "setSettings", settings: patch });
    }
  } catch (_) { /* not on a supported tab; storage.onChanged covers it */ }
}

if (cbAuto) cbAuto.addEventListener("change", () => pushSetting({ autoReveal: cbAuto.checked }));
if (cbHide) cbHide.addEventListener("change", () => pushSetting({ hideDead: cbHide.checked }));
if (cbSupport) cbSupport.addEventListener("change", () => pushSetting({ supportHidden: !cbSupport.checked }));

refresh();
