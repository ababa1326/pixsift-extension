# PixSift — Privacy Policy

_Last updated: June 12, 2026_

PixSift does **not** collect, store, transmit, sell, or share any user data. There are
no analytics, no telemetry, no advertising, and no tracking of any kind.

## What happens locally

All of PixSift's work — scanning the current page for images, filtering, selecting,
naming, and building ZIP archives — happens entirely inside your browser. Image URLs,
your selections, and your settings never leave your device.

## Network requests

PixSift makes network requests only to fetch the image files **you explicitly choose**
to download or include in a ZIP archive. No other requests are made.

If a future release enables Pro purchases, license checks will be handled by
ExtensionPay (https://extensionpay.com) and payments by Stripe. In that case PixSift
would only verify your license status; no browsing data would be involved. Their
privacy policies govern those services.

## Permissions

- **activeTab / scripting** — used only when you open PixSift, to scan the page you
  are viewing. PixSift has no persistent content scripts and no access to your
  browsing otherwise.
- **downloads** — saves the files you choose into your browser's download folder.
- **storage** — keeps your preferences (and, if payments are ever enabled, a cached
  license status) on your device.
- **Optional host access (`<all_urls>`)** — requested at runtime only if you use ZIP
  export, because building a ZIP requires fetching the image bytes you selected.
  Standard downloads never need it.

## Changes & contact

Changes to this policy will be posted in this repository. Questions: open an issue at
https://github.com/ababa1326/pixsift-extension/issues or email andybernabe13@gmail.com.
