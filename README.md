# PixSift

PixSift is a polished, minimal-permission bulk image downloader for Chrome. It finds images in the current page's live DOM, lets the user select and filter them, and downloads them individually or as a ZIP.

The trust model is deliberate:

- No host permissions at install
- No analytics, telemetry, ads, or tracking
- Local-only scanning, filtering, naming, and ZIP creation
- No persistent content script
- Open source under the MIT License

## Features

- Resolves the largest `srcset` candidate
- Finds standard, lazy-loaded, picture, CSS background, and open shadow-root images
- Dimension, type, and URL filters
- Naming tokens: `{site}`, `{index}`, `{name}`, and `{date}`
- Four-at-a-time standard downloads
- Six-at-a-time ZIP fetching with timeout, progress, cancel, and failed-item fallback
- Friendly restricted-page and empty states
- Keyboard navigation and dark mode

`PAYMENTS_ENABLED` is `false` for launch, so all Pro features are available free. The ExtPay client is vendored and wired for a later one-time $4.99 Pro unlock.

## Permissions

- `activeTab`: temporary access to the current page after the user opens PixSift.
- `scripting`: injects the scanner on demand; no content script runs persistently.
- `downloads`: saves user-selected images and generated ZIP files.
- `storage`: saves local preferences and a cached license status.
- Optional `<all_urls>`: requested only when the user chooses ZIP, so selected cross-origin image bytes can be fetched locally.

## Development

There is no build step. Load this directory as an unpacked extension from `chrome://extensions` after enabling Developer mode.

Regenerate icons with:

```powershell
.\tools\rasterize.ps1
```

The rasterizer uses an installed Chrome or Edge headless executable. It writes `icons/icon16.png`, `icon32.png`, `icon48.png`, and `icon128.png`.

## Screenshots

Store screenshots will be added before publication.

## Third-Party Libraries

- JSZip 3.10.1, vendored from the official npm package
- ExtPay, vendored from the official `Glench/ExtPay` distribution

## License

MIT
