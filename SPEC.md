# PixSift — Image Downloader (Chrome MV3 extension)

## Positioning (informs every copy/UI decision)
The trustworthy, minimal-permission bulk image downloader. The category leader
(Imageye, 1M users) charges a subscription; most rivals are abandoned, over-permissioned,
or literal adware. PixSift is: **no ads, no tracking, no host permissions at install,
100% local processing, nice UI, free core + one-time Pro unlock.**

## Tech constraints
- Manifest V3, vanilla JS/HTML/CSS only. No build step, no framework, no bundler.
- Vendored libraries allowed (committed to repo, no remote code — MV3 requirement):
  - `vendor/jszip.min.js` (JSZip 3.x) for Pro ZIP export.
  - `vendor/extpay.js` (ExtensionPay client, from https://github.com/Glench/ExtPay —
    vendor the dist file) for payments.
- All processing local. The ONLY permitted network calls: image fetches initiated by
  the user's own download/ZIP actions, and ExtPay's own API calls when payments are on.
- No analytics, no telemetry, no external fonts (system font stack).

## Manifest / permissions (the trust story — keep EXACTLY this minimal)
- `"permissions": ["activeTab", "scripting", "downloads", "storage"]`
- `"optional_host_permissions": ["<all_urls>"]` — requested at RUNTIME only when the
  user first uses ZIP export (cross-origin fetch needs it). Plain downloads go through
  `chrome.downloads` and need no host permissions.
- Action = popup. No content scripts declared in the manifest (injected on demand via
  `chrome.scripting.executeScript` after the user clicks the icon).
- ExtPay requires its background integration + permissions per its README — follow it,
  but do not add anything beyond what ExtPay's docs require.

## Architecture
- `manifest.json`, `popup.html/css/js`, `scanner.js` (injected scanner),
  `background.js` (service worker: ExtPay init + download orchestration),
  `shared.js` (constants, license check helper), `vendor/`, `icons/`.
- Flow: user clicks icon → popup opens → popup injects `scanner.js` into the active
  tab → scanner returns image list via message → popup renders grid.

## Scanner (`scanner.js`) — collect images from the live DOM
1. `<img>`: resolve best candidate from `srcset` (largest descriptor) else `src`;
   also check lazy attrs: `data-src`, `data-lazy-src`, `data-original`, `data-srcset`.
2. `<picture><source>`: best srcset candidate.
3. CSS `background-image` on all elements (computed style, parse `url(...)`, skip
   gradients).
4. Open shadow roots: recurse.
5. Capture per image: URL, naturalWidth/Height (load if needed, but don't block: report
   dimensions lazily via a second message once loaded), MIME guess from extension/URL.
6. Dedupe by URL. Skip `data:` URLs under 5KB (sprites/placeholders); keep larger ones.
   Include `blob:` URLs (mark them — they can't be fetched cross-context; download via
   in-page fetch inside the injected script, returning an ArrayBuffer, when needed).
7. Cap at 600 images; if more, report count and keep the largest 600 by area.

## Popup UI — the "nice UI" thesis; this must look genuinely polished
- Width 720px, max-height 560px. Header: logo + "N images found" + Rescan button.
- Responsive thumbnail grid (~140px cells, object-fit cover, rounded corners, subtle
  hover lift). Hover overlay: dimensions + format chip. Click toggles selection
  (checkmark badge + accent border). Drag-select not required.
- Toolbar (sticky): Select all / none · selected count · **Download** (primary button)
  · Filters (Pro) · ZIP (Pro) · Naming (Pro) · gear.
- Filters panel (Pro): min width, min height (number inputs), type checkboxes
  (JPG/PNG/WebP/SVG/GIF/AVIF), URL contains. Filters apply live to the grid.
- Naming (Pro): pattern input with tokens `{site}`, `{index}`, `{name}`, `{date}`;
  live preview line.
- Footer: "100% local · no ads · no tracking" + Pro status ("PixSift Pro" badge or
  "Unlock Pro – $4.99 once" link) + version.
- Dark mode via `prefers-color-scheme`. Empty state (0 images) and "can't run on this
  page" state (chrome://, Web Store) must be designed, not blank.
- Keyboard: arrows move focus, space toggles selection, Enter downloads selection.

## Download behavior
- Free path: `chrome.downloads.download` per selected image, max 4 concurrent, into
  the default downloads dir (subfolder `PixSift/{site}/` via `filename`). Sanitize
  filenames; derive extension from MIME/URL; on conflict `uniquify`.
- Pro ZIP: ensure `<all_urls>` granted (request on first use with a friendly modal
  explaining exactly why) → fetch each image (6 concurrent, 20s timeout) → JSZip →
  single `{site}-images.zip` download. Failed fetches: collect and offer "download
  failed items individually" fallback. Show progress bar + cancel.
- Free tier limit: up to 25 images per download action. >25 selected prompts the Pro
  card. (Scanning/preview is never limited.)

## Pro / payments
- Pro features: filters, ZIP export, naming patterns, >25 bulk downloads.
- `shared.js` exposes `isPro()`; ALL gates go through it.
- `PAYMENTS_ENABLED = false` constant for launch: when false, `isPro()` returns true
  and Pro UI shows a "Pro — free during launch" pill instead of paywalls. When flipped
  true, ExtPay (`extpay.getUser()`, cached in storage) drives it: $4.99 one-time.
  ExtPay extension id placeholder: `pixsift` (registered later).
- Upgrade card copy: "PixSift Pro — $4.99 once. No subscription. Filters, ZIP export,
  naming patterns, unlimited bulk."

## Icons & store assets
- `icons/icon.svg`: simple geometric mark — rounded square, stylized funnel-over-photo
  glyph, indigo (#4F46E5) on white / white on indigo dark variant. Generate
  16/32/48/128 PNGs from it (write `tools/rasterize.ps1` that uses headless Chrome
  `--screenshot` on an HTML page sized per icon — same technique as og.png in sibling
  projects — so PNGs can be regenerated; commit the PNGs).
- `store/LISTING.md`: paste-ready title, summary (132 chars max), full description
  (lead with trust: minimal permissions at install, local-only, no ads/tracking, one-time
  Pro not subscription), category Productivity/Tools, single-purpose justification,
  permission justifications (one paragraph per permission — required by review),
  privacy disclosures (no data collected).

## Repo hygiene
- `git init`; set repo-local identity: user.name `ababa1326`,
  user.email `ababa1326@users.noreply.github.com`. Do NOT push.
- `README.md`: what it is, trust positioning, permission explanations, screenshots
  placeholder, MIT LICENSE file. (Repo will be public = open-source trust signal.)
- Initial commit when done.

## QA checklist (self-review against this before finishing; fix all failures)
- [ ] Loads as unpacked extension with zero manifest warnings.
- [ ] Wikipedia article: finds content images, downloads 3 selected, correct filenames.
- [ ] An Unsplash search page: srcset images resolve to LARGE candidates, not thumbs.
- [ ] A site with CSS background heroes: backgrounds appear in grid.
- [ ] chrome:// page: friendly "can't run here" state, no errors.
- [ ] 0-image page: designed empty state.
- [ ] Free limit: selecting 26+ triggers Pro card (with PAYMENTS_ENABLED=false shows
      "free during launch" and proceeds).
- [ ] ZIP: permission prompt → progress → valid zip opens; a CORS-failing image lands
      in the failed list, not a corrupt zip.
- [ ] Dark mode renders correctly. No console errors anywhere.
- [ ] `grep` the codebase: no fetch/XHR to any domain except user-initiated image URLs
      and ExtPay endpoints; no Google Analytics/telemetry of any kind.
