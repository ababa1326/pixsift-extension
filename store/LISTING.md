# Chrome Web Store Listing

## Title

PixSift - Image Downloader

## Summary

Download page images in bulk with minimal permissions, local-only processing, no ads, and no tracking.

## Category

Productivity / Tools

## Full Description

PixSift is the trustworthy bulk image downloader: minimal permissions at install, 100% local processing, no ads, and no tracking.

Open PixSift on any normal web page to see the images in its live DOM, including responsive `srcset` images, lazy-loaded images, picture sources, CSS backgrounds, and images inside open shadow roots. Select exactly what you need, then download individual files or package them into a ZIP.

Why PixSift:

- No host permissions at install
- No analytics, telemetry, ads, or tracking
- Image discovery and processing stay in your browser
- Responsive image candidates are resolved to their largest available versions
- Filter by dimensions, file type, or URL
- Build useful filenames with simple naming tokens
- Export selected images as one ZIP
- Light and dark mode

PixSift Pro is a one-time $4.99 unlock, not a subscription. Pro includes filters, ZIP export, naming patterns, and unlimited bulk downloads. During launch, Pro features are available free.

ZIP export asks for access to websites only when you first choose ZIP. This is necessary for your browser to fetch the image files you selected across different sites. Standard downloads do not need that permission.

## Single-Purpose Justification

PixSift has one purpose: find images visible or referenced in the current page's live DOM and let the user download selected images individually or as a ZIP.

## Permission Justifications

### activeTab

PixSift uses `activeTab` only after the user opens the extension. It grants temporary access to the current tab so PixSift can inspect that page without requesting permanent access to browsing activity or every website at install.

### scripting

PixSift uses `scripting` to inject its local scanner into the active page on demand. There are no persistent manifest content scripts; scanning happens only when the user opens PixSift or presses Rescan.

### downloads

PixSift uses `downloads` to save image files and user-created ZIP archives into the browser's default downloads directory. Downloads occur only after an explicit user action.

### storage

PixSift uses `storage` to save local preferences and, when payments are enabled, cache the user's PixSift Pro license status. No stored data is used for analytics or tracking.

### Optional host access

PixSift declares optional `<all_urls>` host access but does not receive it at install. It asks at runtime only when the user chooses ZIP export, because ZIP creation must fetch selected image bytes that may be hosted on other domains. The permission is not needed for standard downloads.

## Privacy Disclosures

PixSift does not collect, transmit, sell, or share personal data, browsing history, website content, image URLs, selections, or usage data. There is no analytics, telemetry, advertising, or tracking. Scanning, filtering, naming, and ZIP creation happen locally in the browser. Network requests are limited to image files the user explicitly chooses to download or include in a ZIP and, when payments are enabled, ExtensionPay requests needed to check or manage a license.
