// Reveal Saved Images — content script
//
// Shows images Google's content filter hides on your own saved / interests /
// collections pages and in the in-page image viewer, where the saved thumbnail
// is replaced with a grey broken-image placeholder. The real source URL still
// lives in each tile's /imgres?imgurl=...&tbnid=... anchor — the filter only
// strips the rendered thumbnail — so we recover that URL and draw the image
// ourselves.
//
// Grid  : inject a click-through <img> into each tile (this is the proven path).
// Viewer: the dialog shares an id (data-sid / data-tbnid / data-viewer-id) with
//         its grid tile, so we map that id back to the tile's imgurl and either
//         fix the viewer's <img> in place or inject one.

(() => {
  "use strict";
  if (window.__revealLoaded) return;
  window.__revealLoaded = true;

  const LOG = (...a) => console.log("%c[Reveal]", "color:#e8710a;font-weight:bold", ...a);
  const STATE = { on: false };

  // User settings (persisted in chrome.storage.local). Defaults chosen so the
  // extension "just works": auto-reveal on, dead tiles hidden, support shown.
  const SETTINGS = { autoReveal: true, hideDead: true, supportHidden: false };

  // When a recovered image is truly dead (source AND Google thumbnail both
  // failed), hide just the broken image so the saved entry's caption/title/
  // controls stay visible. Skipped entirely if the user turned hideDead off.
  function hideDeadTile(img) {
    if (!SETTINGS.hideDead) return;
    img.dataset.revealDead = "1";
    img.style.display = "none";
  }

  const PLACEHOLDER = /1x1_transparent\.png|cleardot|gstatic\.com\/images\/branding|^data:/i;

  const SOURCE = 'a[href*="imgurl="], a[href*="tbnid="], a[href*="imgurl%3D" i], [data-imgurl], [data-iurl], [data-storage-id][data-tbnid]';
  const VIEWER = '[data-viewer-id], [role="dialog"]';

  // Explicit image parameters can point to extensionless CDN endpoints.
  function looksLikeImageUrl(s) {
    try {
      const url = new URL(s);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
    } catch (_) { return false; }
  }
  function tbnUrl(t) {
    return "https://encrypted-tbn0.gstatic.com/images?q=tbn:" + encodeURIComponent(t);
  }
  function goodUrl(u) {
    return u && looksLikeImageUrl(u) && !PLACEHOLDER.test(u);
  }

  // Parse a /imgres anchor -> { u: imgurl, t: tbnid }.
  function parseImgres(a) {
    try {
      const link = new URL(a.getAttribute("href") || "/", document.baseURI);
      let p = link.searchParams;
      if (!p.has("imgurl")) {
        for (const key of ["url", "q", "target"]) {
          const value = p.get(key);
          if (!value || !value.includes("imgurl=")) continue;
          const nested = new URL(value, link);
          if (nested.pathname === "/imgres") { p = nested.searchParams; break; }
        }
      }
      let u = p.get("imgurl") || a.dataset.imgurl || a.dataset.iurl;
      if (u && /^https?%3a/i.test(u)) u = decodeURIComponent(u);
      if (u && u.startsWith("//")) u = "https:" + u;
      const t = p.get("tbnid") || link.searchParams.get("tbnid") || a.dataset.tbnid;
      if (goodUrl(u)) return { u, t };
      if (t) return { u: null, t };
    } catch (_) {}
    return null;
  }

  const ID_ATTRS = [
    "data-storage-id", "data-id", "data-sid", "data-tbnid", "data-viewer-id", "data-vhid"
  ];

  // Map shared ids -> source, so the viewer can look its image back up.
  function buildMap() {
    const m = Object.create(null);
    // Only overwrite an existing entry if the new one is "fuller" (has a real
    // imgurl), so a tbn-only anchor can't clobber a mapping with a real URL.
    const put = (k, r) => {
      const prev = m[k];
      if (!prev || (!goodUrl(prev.u) && goodUrl(r.u))) m[k] = r;
    };
    document.querySelectorAll(SOURCE).forEach((a) => {
      if (a.closest(VIEWER)) return;
      const r = parseImgres(a);
      if (!r) return;
      let el = a;
      for (let i = 0; i < 8 && el; i++, el = el.parentElement) {
        for (const k of ID_ATTRS) {
          const v = el.getAttribute && el.getAttribute(k);
          if (v) { put(v, r); put(v.replace(/^sliv-/, ""), r); }
        }
      }
      if (r.t) put("tbn:" + r.t, r);
    });
    return m;
  }

  function pickUrl(info) {
    if (goodUrl(info.u)) return info.u;
    if (info.t) return tbnUrl(info.t);
    return null;
  }

  // Resolve {u,t} for an element: its own /imgres anchor first (so it tracks the
  // currently selected image), then any shared id mapped back to a source.
  function resolveInfo(el, map) {
    let node = el;
    for (let i = 0; i < 10 && node; i++, node = node.parentElement) {
      if (node.matches && node.matches(SOURCE)) {
        const r = parseImgres(node); if (r) return r;
      }
      if (node === el && !node.matches(VIEWER)) {
        const a = node.querySelector(SOURCE);
        if (a) { const r = parseImgres(a); if (r) return r; }
      }
      for (const k of ID_ATTRS) {
        const v = node.getAttribute && node.getAttribute(k);
        if (v) { const key = v.replace(/^sliv-/, ""); if (map[key]) return map[key]; }
      }
      const tb = node.getAttribute && node.getAttribute("data-tbnid");
      if (tb) return map["tbn:" + tb] || { u: null, t: tb };
      if (node.matches(VIEWER)) break;
    }
    return null;
  }


  // Create a click-through overlay image.
  function makeImg(url, tbnid, mode) {
    const img = document.createElement("img");
    img.className = "reveal-img";
    img.dataset.u = url;
    img.referrerPolicy = "no-referrer";
    img.loading = "lazy";
    Object.assign(img.style, {
      position: "absolute", inset: "0", width: "100%", height: "100%",
      objectFit: mode, zIndex: "5", background: "transparent", pointerEvents: "none"
    });
    let stage = 0;
    img.onerror = () => {
      if (stage === 0 && tbnid && url !== tbnUrl(tbnid)) { stage = 1; img.src = tbnUrl(tbnid); }
      else { img.onerror = null; hideDeadTile(img); }
    };
    img.src = url;
    return img;
  }

  const hosts = new Map();
  function restoreHost(host) {
    const original = hosts.get(host);
    host.querySelector(":scope > img.reveal-img")?.remove();
    if (original) {
      Object.assign(host.style, original);
      hosts.delete(host);
    }
  }

  function injectOverlay(host, info, active) {
    if (!host) return false;
    const url = pickUrl(info);
    if (!url) return false;
    // If we already injected here, only act when the source changed (handles
    // SPA tile recycling, where a cell is reused for a different saved image).
    active.add(host);
    const existing = host.querySelector(":scope > img.reveal-img");
    if (existing) {
      if (existing.dataset.u === url) return false;
      existing.remove();
    }
    if (!hosts.has(host)) hosts.set(host, {
      position: host.style.position, overflow: host.style.overflow
    });
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.style.overflow = "hidden";
    const r = host.getBoundingClientRect();
    const mode = (r.width > 360 || r.height > 360) ? "contain" : "cover";
    host.appendChild(makeImg(url, info.t, mode));
    return true;
  }

  // Fix an existing <img> in place (keeps Google's own sizing — no "too big").
  // Stash the originals so turning Reveal OFF can fully restore the element.
  function fixImg(img, info) {
    const url = pickUrl(info);
    if (!url) return false;
    if (img.dataset.rev === url && !img.hasAttribute("srcset") &&
        (img.src === url || (info.t && img.src === tbnUrl(info.t)))) return false;
    if (img.dataset.revOrigSrc === undefined) {
      img.dataset.revPolicy = img.referrerPolicy;
      img.dataset.revOrigSrc = img.getAttribute("src") || "";
      img.dataset.revOrigSrcset = img.getAttribute("srcset") || "";
    }
    img.dataset.rev = url;
    img.referrerPolicy = "no-referrer";
    img.removeAttribute("srcset");
    let stage = 0;
    img.onerror = () => {
      if (stage === 0 && info.t && url !== tbnUrl(info.t)) { stage = 1; img.src = tbnUrl(info.t); }
      else { img.onerror = null; }
    };
    img.src = url;
    return true;
  }

  // Stage selection tuning (the viewer's main preview box).
  const STAGE_MIN_WIDTH_FRAC = 0.6;   // ≥60% of the dialog width
  const STAGE_MIN_HEIGHT_PX = 90;     // taller than a toolbar
  const STAGE_MAX_HEIGHT_FRAC = 0.6;  // shorter than 60% of the dialog (not the whole panel)

  function reveal() {
    if (!STATE.on) return;
    let map = null;                    // built lazily, only if the viewer needs it
    const active = new Set();
    let n = 0;

    // 1) GRID (proven): inject into each saved-list tile. Skip anything inside
    //    the viewer dialog so the sidebar keeps its normal layout.
    document.querySelectorAll(SOURCE).forEach((a) => {
      if (a.closest('[role="dialog"], [data-viewer-id]')) return; // leave the viewer alone
      const info = parseImgres(a);
      if (!info) return;
      // Prefer stable data-* attributes over the obfuscated build-hash class.
      if (!info.u && a.querySelector(SOURCE)) return;
      let host = a.closest("[data-storage-id], [data-id], .bkepq") || a.parentElement;
      if (!host || host === document.body || host.querySelectorAll(SOURCE).length > 1) host = a;
      if (host.matches("img, source, picture")) host = host.parentElement;
      if (!host || host === document.body || host === document.documentElement) return;
      if (injectOverlay(host, info, active)) n++;
    });

    // 2) VIEWER main preview (the box at the top). Fill ONLY that top stage —
    //    never the related-images list below it.
    document.querySelectorAll(VIEWER)
      .forEach((d) => {
        if (!d.getClientRects().length || getComputedStyle(d).visibility === "hidden" || d.getAttribute("aria-hidden") === "true") return; // not visible
        if (d.offsetWidth < 240 || d.offsetHeight < 240) return; // not the open panel
        const dr = d.getBoundingClientRect();
        const W = dr.width, H = dr.height;

        // Top stage = the topmost wide-but-not-tall box. Single pass, no array
        // alloc/sort: track the current best (smallest top) while measuring.
        let stageEl = null, bestTop = Infinity;
        const nodes = d.querySelectorAll("div, span, a");
        for (let i = 0; i < nodes.length; i++) {
          const r = nodes[i].getBoundingClientRect();
          if (r.width > W * STAGE_MIN_WIDTH_FRAC &&
              r.height > STAGE_MIN_HEIGHT_PX && r.height < H * STAGE_MAX_HEIGHT_FRAC &&
              r.top < bestTop) {
            bestTop = r.top; stageEl = nodes[i];
          }
        }
        // Never cover an entire dialog or borrow a neighbouring tile.
        if (!stageEl) return;

        const info = resolveInfo(stageEl, (map ||= buildMap())) || resolveInfo(d, map);
        if (!info) return;
        const url = pickUrl(info);
        if (!url) return;

        // If a real image already renders here, leave it.
        const live = stageEl.querySelector("img:not(.reveal-img)");
        if (live) {
          const s = live.currentSrc || live.getAttribute("src");
          if (!live.dataset.rev && s && !PLACEHOLDER.test(s) && !(live.complete && live.naturalWidth === 0)) return;
          if (fixImg(live, info)) n++;
          return;
        }
        // Otherwise inject into the stage (injectOverlay refreshes if the
        // selected related image changed).
        if (injectOverlay(stageEl, info, active)) n++;
      });

    for (const host of hosts.keys()) if (!active.has(host)) restoreHost(host);
    mountButton();
    if (n) LOG("revealed +" + n);
  }

  function clear() {
    for (const host of hosts.keys()) restoreHost(host);
    document.querySelectorAll("img.reveal-img").forEach((n) => n.remove());
    // restore in-place fixed <img> elements to their original src/srcset
    document.querySelectorAll("img[data-rev]").forEach((img) => {
      img.onerror = null;
      if (img.dataset.revOrigSrcset) img.setAttribute("srcset", img.dataset.revOrigSrcset);
      if (img.dataset.revOrigSrc !== undefined) {
        if (img.dataset.revOrigSrc) img.setAttribute("src", img.dataset.revOrigSrc);
        else img.removeAttribute("src");
      }
      if (img.dataset.revPolicy) img.referrerPolicy = img.dataset.revPolicy;
      else img.removeAttribute("referrerpolicy");
      delete img.dataset.revPolicy;
      delete img.dataset.rev;
      delete img.dataset.revOrigSrc;
      delete img.dataset.revOrigSrcset;
    });
    // un-hide any dead tiles/images we hid
    document.querySelectorAll('[data-reveal-dead="1"]').forEach((el) => {
      el.style.display = ""; delete el.dataset.revealDead;
    });
  }

  // ---- scheduling -----------------------------------------------------------

  let observer = null, debounce = null, scrollT = null, passT = null;

  // After an interaction the viewer can take a moment to render; run a single
  // trailing pass rather than stacking four timers per click/keystroke.
  function passes() {
    if (passT) clearTimeout(passT);
    passT = setTimeout(() => { passT = null; if (STATE.on) reveal(); }, 200);
  }

  // Our own floating UI shouldn't trigger reschedules.
  function isOwnUI(el) {
    return !!(el && el.closest &&
      el.closest("#reveal-saved-btn,#reveal-support-wrap,#reveal-support-panel"));
  }

  function start() {
    STATE.on = true;
    reveal();
    passes();
    if (!observer) {
      observer = new MutationObserver(() => {
        if (!STATE.on || debounce) return;
        debounce = setTimeout(() => { debounce = null; reveal(); }, 250);
      });
      observer.observe(document.documentElement, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ["href", "data-imgurl", "data-iurl", "src", "srcset", "aria-hidden", "role", ...ID_ATTRS]
      });
    }
    syncButton();
    LOG("ON");
  }
  function stop() {
    STATE.on = false;
    if (observer) { observer.disconnect(); observer = null; }
    if (passT) { clearTimeout(passT); passT = null; }
    if (debounce) { clearTimeout(debounce); debounce = null; }
    if (scrollT) { clearTimeout(scrollT); scrollT = null; }
    clear();
    syncButton();
    LOG("OFF");
  }

  document.addEventListener("click", (e) => {
    if (STATE.on && !isOwnUI(e.target)) passes();
  }, true);
  document.addEventListener("keydown", (e) => {
    if (STATE.on && (e.key === "ArrowLeft" || e.key === "ArrowRight")) passes();
  }, true);
  window.addEventListener("scroll", () => {
    if (!STATE.on || scrollT) return;
    scrollT = setTimeout(() => { scrollT = null; reveal(); }, 300);
  }, true);

  // ---- floating button ------------------------------------------------------

  function syncButton() {
    const b = document.getElementById("reveal-saved-btn");
    if (!b) return;
    if (STATE.on) {
      b.textContent = "Reveal: ON";
      b.style.background = "#1a73e8";
    } else {
      b.textContent = "Reveal: OFF";
      b.style.background = "#5f6368";
    }
  }
  function mountButton() {
    if (!document.body || document.getElementById("reveal-saved-btn")) return;
    const btn = document.createElement("button");
    btn.id = "reveal-saved-btn";
    btn.type = "button";
    btn.textContent = "Reveal: OFF";
    Object.assign(btn.style, {
      position: "fixed", bottom: "20px", right: "20px", zIndex: "2147483647",
      padding: "10px 14px", borderRadius: "999px", border: "none",
      background: "#5f6368", color: "#fff", font: "600 13px system-ui, sans-serif",
      cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,.3)"
    });
    btn.addEventListener("click", () => {
      if (STATE.on) stop(); else start();
      try { chrome.storage.local.set({ on: STATE.on }); } catch (_) {}
    });
    document.body.appendChild(btn);
    syncButton();
    mountSupport();
  }

  // Floating "Support me" button that opens an inline donate panel (Ko-fi
  // embedded in a frame), so the user can tip without leaving the page.
  const KOFI_USER = "emotiveimpact";
  const KOFI_PAGE = "https://ko-fi.com/" + KOFI_USER;
  const KOFI_EMBED = KOFI_PAGE + "/?hidefeed=true&widget=true&embed=true&preview=true";

  // The user can permanently hide the support UI (e.g. after donating). This is
  // an honour-system dismiss stored locally — there is no way to *detect* a
  // donation (Ko-fi's frame is sandboxed and we keep zero tracking).
  function hideSupportForever() {
    SETTINGS.supportHidden = true;
    try { chrome.storage.local.set({ supportHidden: true }); } catch (_) {}
    const b = document.getElementById("reveal-support-wrap");
    if (b) b.remove();
    const p = document.getElementById("reveal-support-panel");
    if (p) p.remove();
  }

  function mountSupport() {
    if (!document.body || document.getElementById("reveal-support-wrap")) return;
    if (SETTINGS.supportHidden) return;          // user/setting dismissed it
    buildSupportButton();
  }

  function buildSupportButton() {
    if (document.getElementById("reveal-support-wrap")) return;

    const wrap = document.createElement("div");
    wrap.id = "reveal-support-wrap";
    Object.assign(wrap.style, {
      position: "fixed", bottom: "62px", right: "20px", zIndex: "2147483647",
      display: "inline-flex", alignItems: "stretch",
      borderRadius: "999px", overflow: "hidden",
      boxShadow: "0 2px 8px rgba(0,0,0,.3)"
    });

    const btn = document.createElement("button");
    btn.id = "reveal-support-btn";
    btn.type = "button";
    btn.textContent = "Support me";
    Object.assign(btn.style, {
      padding: "9px 12px", border: "none",
      background: "#00b9fe", color: "#fff", font: "700 13px system-ui, sans-serif",
      cursor: "pointer"
    });
    btn.addEventListener("click", toggleSupportPanel);

    // small × to dismiss the whole support button forever
    const x = document.createElement("button");
    x.id = "reveal-support-x";
    x.type = "button";
    x.textContent = "✕";
    x.title = "Hide this";
    Object.assign(x.style, {
      padding: "0 10px 0 8px", border: "none",
      background: "#0098d4", color: "#fff", font: "700 12px system-ui, sans-serif",
      cursor: "pointer"
    });
    x.addEventListener("click", (e) => { e.stopPropagation(); hideSupportForever(); });

    wrap.appendChild(btn);
    wrap.appendChild(x);
    document.body.appendChild(wrap);
  }

  function toggleSupportPanel() {
    const existing = document.getElementById("reveal-support-panel");
    if (existing) { existing.remove(); return; }

    const panel = document.createElement("div");
    panel.id = "reveal-support-panel";
    Object.assign(panel.style, {
      position: "fixed", bottom: "104px", right: "20px", zIndex: "2147483647",
      width: "340px", height: "560px", maxHeight: "70vh", borderRadius: "14px",
      overflow: "hidden", background: "#fff",
      boxShadow: "0 8px 30px rgba(0,0,0,.35)", border: "1px solid rgba(0,0,0,.1)"
    });

    // close (×) button
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "✕";
    Object.assign(close.style, {
      position: "absolute", top: "6px", right: "8px", zIndex: "2",
      width: "26px", height: "26px", borderRadius: "50%", border: "none",
      background: "rgba(0,0,0,.55)", color: "#fff", cursor: "pointer",
      font: "700 13px system-ui, sans-serif", lineHeight: "26px", padding: "0"
    });
    close.addEventListener("click", () => panel.remove());

    // fallback link, shown if the frame is blocked by the page's CSP
    const fallback = document.createElement("div");
    Object.assign(fallback.style, {
      position: "absolute", inset: "0", display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center", gap: "12px", padding: "24px",
      textAlign: "center", font: "500 14px system-ui, sans-serif", color: "#333"
    });
    fallback.innerHTML =
      "<div>This page won't let the donate form load inline.</div>";
    const flink = document.createElement("a");
    flink.href = KOFI_PAGE;
    flink.target = "_blank";
    flink.rel = "noopener noreferrer";
    flink.textContent = "🍺 Open my Ko-fi page";
    Object.assign(flink.style, {
      padding: "10px 16px", borderRadius: "999px", background: "#00b9fe",
      color: "#fff", textDecoration: "none", font: "700 14px system-ui, sans-serif"
    });
    fallback.appendChild(flink);

    const frame = document.createElement("iframe");
    frame.src = KOFI_EMBED;
    frame.title = "Support me on Ko-fi";
    Object.assign(frame.style, {
      position: "absolute", top: "0", left: "0", zIndex: "1",
      width: "100%", height: "calc(100% - 32px)", border: "0", background: "#fff"
    });
    // If the frame loads, hide the fallback; if it never loads, fallback stays.
    let loaded = false;
    frame.addEventListener("load", () => { loaded = true; fallback.style.display = "none"; });
    setTimeout(() => { if (!loaded) fallback.style.display = "flex"; }, 2500);

    // "Already donated? Hide this 🙏" — lets a supporter dismiss the button.
    const hideBar = document.createElement("div");
    Object.assign(hideBar.style, {
      position: "absolute", bottom: "0", left: "0", right: "0", zIndex: "3",
      padding: "7px 10px", textAlign: "center", background: "rgba(255,255,255,.95)",
      borderTop: "1px solid #eee", font: "600 12px system-ui, sans-serif"
    });
    const hideLink = document.createElement("a");
    hideLink.href = "#";
    hideLink.textContent = "Already donated? Hide this 🙏";
    hideLink.style.color = "#0098d4";
    hideLink.style.textDecoration = "none";
    hideLink.addEventListener("click", (e) => { e.preventDefault(); hideSupportForever(); });
    hideBar.appendChild(hideLink);

    panel.appendChild(fallback);
    panel.appendChild(frame);
    panel.appendChild(close);
    panel.appendChild(hideBar);
    document.body.appendChild(panel);
  }

  // Apply a settings object to live state (re-render where needed).
  function applySettings(s) {
    if (!s) return;
    if (typeof s.autoReveal === "boolean") SETTINGS.autoReveal = s.autoReveal;
    if (typeof s.hideDead === "boolean") SETTINGS.hideDead = s.hideDead;
    if (typeof s.supportHidden === "boolean") SETTINGS.supportHidden = s.supportHidden;

    // support button visibility reacts immediately
    const wrap = document.getElementById("reveal-support-wrap");
    if (SETTINGS.supportHidden) {
      if (wrap) wrap.remove();
      const p = document.getElementById("reveal-support-panel");
      if (p) p.remove();
    } else if (!wrap) {
      buildSupportButton();
    }
    // hideDead changes take effect on the next reveal pass
    if (STATE.on) reveal();
  }

  // ---- popup + storage ------------------------------------------------------

  try {
    chrome.runtime.onMessage.addListener((msg, _s, send) => {
      if (msg && msg.type === "toggle") {
        STATE.on ? stop() : start();
        try { chrome.storage.local.set({ on: STATE.on }); } catch (_) {}
        send && send({ on: STATE.on, settings: SETTINGS });
      } else if (msg && msg.type === "status") {
        const images = [...document.querySelectorAll("img.reveal-img, img[data-rev]")];
        const sources = [...document.querySelectorAll(SOURCE)].filter(a => parseImgres(a)).length;
        const loaded = images.filter(i => i.complete && i.naturalWidth > 0).length;
        const failed = images.filter(i => i.complete && !i.naturalWidth).length;
        send && send({ on: STATE.on, settings: SETTINGS, sources, loaded, failed });
      } else if (msg && msg.type === "setSettings") {
        applySettings(msg.settings);
        try { chrome.storage.local.set(SETTINGS); } catch (_) {}
        send && send({ ok: true, settings: SETTINGS });
      }
      return true;
    });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== "local") return;
      if (ch.on) {
        if (ch.on.newValue && !STATE.on) start();
        else if (!ch.on.newValue && STATE.on) stop();
      }
      // react to settings changed from the popup in another tab
      const s = {};
      let any = false;
      ["autoReveal", "hideDead", "supportHidden"].forEach((k) => {
        if (ch[k]) { s[k] = ch[k].newValue; any = true; }
      });
      if (any) applySettings(s);
    });
  } catch (_) {}

  // ---- boot -----------------------------------------------------------------

  function boot() {
    try {
      chrome.storage.local.get(
        ["on", "autoReveal", "hideDead", "supportHidden"],
        (r) => {
          r = r || {};
          if (typeof r.autoReveal === "boolean") SETTINGS.autoReveal = r.autoReveal;
          if (typeof r.hideDead === "boolean") SETTINGS.hideDead = r.hideDead;
          if (typeof r.supportHidden === "boolean") SETTINGS.supportHidden = r.supportHidden;
          mountButton();
          // Auto-reveal: turn on by default on supported pages unless the user
          // explicitly turned it off, OR honor an explicit stored on=true.
          if (r.on === true || (SETTINGS.autoReveal && r.on !== false)) start();
        }
      );
    } catch (_) {
      mountButton();
      if (SETTINGS.autoReveal) start();
    }
  }
  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot);

  window.__revealSavedImages = { reveal, start, stop, state: STATE, settings: SETTINGS };
})();
