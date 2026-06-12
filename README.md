<div align="center">

# 👁️ Reveal Saved Images

**Show the images Google hides on your own saved pages.**

Google's content filter turns images you *deliberately saved* into grey
broken-image boxes. Reveal shows them again — instantly, privately, in your
browser.

[Install free](#-install-free) · [One-click version — $7.99](#-one-click-version)
· [Buy me a coffee](#-support)

</div>

---

## The problem

You save images to Google — saved lists, interests, collections. Some come back
as a **grey broken-image box** instead of the picture. The image isn't gone.
Google's "explicit content" filter just decided not to show it to you — on your
*own* saved page.

And the filter is wrong constantly. It hides things that aren't explicit at all:

- **Product photos** — bodywear, swimwear, lingerie (the brand *Nude Barre* had
  its own catalog hidden, plus the news articles about it).
- **Medical & anatomy** — health education, dermatology, reference images.
- **Art** — classical paintings, sculpture, life-drawing reference.
- **Your own saved pictures** — things you chose to keep, shown back as broken boxes.

You're an adult. What you save is your call, not an algorithm's.

## What Reveal does

✅ **Shows the real image** wherever Google replaced your saved thumbnail with a
broken box — on saved, interests, and collections pages, and in the image viewer
panel.

✅ **One simple toggle.** A floating **Reveal: OFF / ON** button and a toolbar
icon. You decide when it runs.

✅ **Private by design.** No telemetry, no analytics, no accounts. The extension
itself sends nothing about you anywhere — the only thing it stores is your on/off
setting (`storage` permission). Showing a saved image does load it directly from
the website that hosts it (and Google's thumbnail CDN as a fallback), exactly as
the page normally would; it's sent with `no-referrer` so those hosts can't see
which Google page you were on. See [Privacy](#privacy) for the full detail.

✅ **Works everywhere you save** — across all Google country domains.

### The honest limit

Google hides the picture but leaves the real image link in the page — that's what
Reveal reads. It works on **saved / interests / collections** pages and the viewer.
It does **not** touch normal Google image *search* (a different mechanism), and if
an image was deleted at its original website, nothing can bring it back — Reveal
hides those broken images so your list stays clean (you can turn that off in
Settings).

---

## 🆓 Install (free)

The full extension is free to use, with source you can read and verify. Build
it yourself in 30 seconds:

1. [Download this folder](#) (or `git clone`)
2. Open `chrome://extensions`
3. Turn on **Developer mode** (top-right)
4. Click **Load unpacked** → select the folder
5. Open a saved list, e.g. `https://www.google.com/interests/saved/list/...`

## ⚡ One-click version — $7.99

Don't want to fiddle with Developer mode? The packaged build installs in one
click and **auto-updates** whenever Google changes its layout (which it does
often — keeping this working is the ongoing work you're paying for).

> ### → [Get the one-click build — $7.99 (lifetime updates)](#)
> *Secure checkout via Gumroad. One-time payment, no subscription.*

Same tool, zero setup, and updates land automatically.

## ☕ Support

If the free version saved you a headache and you'd like to say thanks:

> ### → [🍺 Buy me a beer](https://ko-fi.com/emotiveimpact)

Completely optional — it keeps me motivated to keep Reveal working as Google
changes things.

---

## How to use

- By default Reveal **turns on automatically** on your saved pages — images just
  appear. You can switch this off in the toolbar popup under **Settings**.
- Toggle manually any time with the floating **Reveal: OFF / ON** button
  (bottom-right) or the toolbar icon. Your choice is remembered between page loads.
- In the viewer panel, the main preview is restored and updates as you select
  different related images.
- **Settings** (in the popup): auto-reveal on/off, hide unavailable images on/off,
  and show/hide the floating "Support me" button.

**If images don't show:** confirm you're on a Google `/interests`, `/save`, or
`/collections` page, toggle OFF then ON, or reload (Google loads saved images
lazily).

## Privacy

- **No telemetry, no analytics, no accounts.** The extension never reports your
  activity, identity, or which images you view to anyone. The only data it stores
  is your on/off and settings flags, kept locally via the `storage` permission.
- **Showing an image fetches it.** Reveal works by loading the real picture from
  the website that originally hosted it (and, as a fallback, Google's thumbnail
  CDN at `gstatic.com`). That's a normal image request — the host can see your IP,
  just like visiting any web page. Requests are sent with `referrerPolicy="no-referrer"`
  so the host can't tell which Google page you were on.
- **The "Support me" button** loads a Ko-fi donation panel **only if you click
  it**. Ko-fi is a third party; nothing about a donation is read back into the
  extension. You can hide the button in Settings.
- The source is open — read `content.js` and verify all of the above yourself.

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | Extension config (Manifest V3) |
| `content.js` | The reveal logic |
| `popup.html` / `popup.js` | Toolbar popup |
| `icons/` | Toolbar icons + source `icon.svg` |

## License

© 2026 EmotiveImpact. **All rights reserved.** The source is public so you can
read, verify, and use the extension — but copying, modifying, redistributing, or
reusing the code in other projects is **not** permitted without written
permission. Any reference to this project must credit the author and link back
here. See [LICENSE](LICENSE) for full terms.

---

<div align="center">
<sub>Runs only on Google saved / interests / collections pages. Not affiliated with Google.</sub>
</div>
