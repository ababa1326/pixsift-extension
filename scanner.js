(function () {
  "use strict";

  if (globalThis.__pixSiftScannerInstalled) {
    return;
  }
  globalThis.__pixSiftScannerInstalled = true;

  const MAX_IMAGES = 600;
  const LAZY_SOURCE_ATTRIBUTES = [
    "data-src",
    "data-lazy-src",
    "data-original"
  ];

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message && message.type === "PIXSIFT_SCAN") {
      scanPage()
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error.message }));
      return true;
    }

    if (message && message.type === "PIXSIFT_FETCH_BLOB") {
      fetchBlob(message.url)
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error.message }));
      return true;
    }

    return false;
  });

  async function scanPage() {
    const found = new Map();
    const roots = collectRoots(document);

    for (const root of roots) {
      for (const image of root.querySelectorAll("img")) {
        collectImageElement(image, found);
      }

      for (const source of root.querySelectorAll("picture source")) {
        const srcset = source.getAttribute("srcset") || source.getAttribute("data-srcset");
        addCandidate(found, bestFromSrcset(srcset), {
          width: 0,
          height: 0,
          source: "picture",
          probeDimensions: true
        });
      }

      for (const element of root.querySelectorAll("*")) {
        const background = getComputedStyle(element).backgroundImage;
        for (const url of urlsFromBackground(background)) {
          addCandidate(found, url, {
            width: element.clientWidth || 0,
            height: element.clientHeight || 0,
            source: "background",
            probeDimensions: true
          });
        }
      }
    }

    const all = Array.from(found.values());
    const totalCount = all.length;
    all.sort((a, b) => imageArea(b) - imageArea(a));
    const images = all.slice(0, MAX_IMAGES);

    for (const image of images) {
      if (image.probeDimensions || !image.width || !image.height) {
        loadDimensions(image);
      }
      delete image.probeDimensions;
    }

    return {
      ok: true,
      images,
      totalCount,
      capped: totalCount > MAX_IMAGES,
      page: {
        title: document.title,
        url: location.href,
        hostname: location.hostname
      }
    };
  }

  function collectRoots(startRoot) {
    const roots = [startRoot];
    for (let index = 0; index < roots.length; index += 1) {
      for (const element of roots[index].querySelectorAll("*")) {
        if (element.shadowRoot) {
          roots.push(element.shadowRoot);
        }
      }
    }
    return roots;
  }

  function collectImageElement(image, found) {
    const srcsets = [
      image.getAttribute("srcset"),
      image.getAttribute("data-srcset")
    ];
    let url = "";
    for (const srcset of srcsets) {
      url = bestFromSrcset(srcset);
      if (url) {
        break;
      }
    }

    if (!url) {
      for (const attribute of LAZY_SOURCE_ATTRIBUTES) {
        const value = image.getAttribute(attribute);
        if (value) {
          url = value;
          break;
        }
      }
    }

    url = url || image.currentSrc || image.src;
    addCandidate(found, url, {
      width: image.naturalWidth || image.clientWidth || image.width || 0,
      height: image.naturalHeight || image.clientHeight || image.height || 0,
      source: "img",
      alt: image.alt || "",
      probeDimensions: !image.naturalWidth || !image.naturalHeight
    });
  }

  function bestFromSrcset(srcset) {
    if (!srcset) {
      return "";
    }

    const candidates = srcset
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const match = part.match(/^(\S+)(?:\s+([\d.]+)(w|x))?$/);
        if (!match) {
          return null;
        }
        const value = Number(match[2] || 1);
        const score = match[3] === "x" ? value * 10000 : value;
        return { url: match[1], score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);

    return candidates.length ? candidates[0].url : "";
  }

  function urlsFromBackground(background) {
    if (!background || background === "none") {
      return [];
    }
    const urls = [];
    const expression = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^'")]+))\s*\)/gi;
    let match;
    while ((match = expression.exec(background))) {
      urls.push(match[1] || match[2] || match[3]);
    }
    return urls;
  }

  function addCandidate(found, rawUrl, metadata) {
    const url = normalizeUrl(rawUrl);
    if (!url || shouldSkipDataUrl(url)) {
      return;
    }

    const existing = found.get(url);
    const candidate = {
      url,
      width: metadata.width || 0,
      height: metadata.height || 0,
      mime: guessMime(url),
      isBlob: url.startsWith("blob:"),
      source: metadata.source,
      alt: metadata.alt || "",
      probeDimensions: Boolean(metadata.probeDimensions)
    };

    if (!existing || imageArea(candidate) > imageArea(existing)) {
      found.set(url, candidate);
    }
  }

  function normalizeUrl(rawUrl) {
    if (!rawUrl) {
      return "";
    }
    try {
      return new URL(String(rawUrl).trim(), document.baseURI).href;
    } catch (error) {
      return "";
    }
  }

  function shouldSkipDataUrl(url) {
    if (!url.startsWith("data:")) {
      return false;
    }
    const comma = url.indexOf(",");
    if (comma === -1) {
      return true;
    }
    const payload = url.slice(comma + 1);
    let estimatedBytes;
    if (/;base64/i.test(url.slice(0, comma))) {
      estimatedBytes = Math.floor(payload.length * 0.75);
    } else {
      try {
        estimatedBytes = decodeURIComponent(payload).length;
      } catch (error) {
        estimatedBytes = payload.length;
      }
    }
    return estimatedBytes < 5 * 1024;
  }

  function guessMime(url) {
    if (url.startsWith("data:")) {
      const match = url.match(/^data:([^;,]+)/i);
      return match ? match[1].toLowerCase() : "image";
    }
    const pathname = safePathname(url);
    const extension = (pathname.match(/\.([a-z0-9]+)$/i) || [])[1];
    const mimeByExtension = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      svg: "image/svg+xml",
      gif: "image/gif",
      avif: "image/avif",
      bmp: "image/bmp",
      ico: "image/x-icon"
    };
    return mimeByExtension[(extension || "").toLowerCase()] || "image";
  }

  function safePathname(url) {
    try {
      return new URL(url).pathname;
    } catch (error) {
      return "";
    }
  }

  function imageArea(image) {
    return (image.width || 0) * (image.height || 0);
  }

  function loadDimensions(image) {
    const probe = new Image();
    probe.onload = () => {
      image.width = probe.naturalWidth;
      image.height = probe.naturalHeight;
      chrome.runtime.sendMessage({
        type: "PIXSIFT_DIMENSIONS",
        url: image.url,
        width: image.width,
        height: image.height
      }).catch(() => {});
    };
    probe.src = image.url;
  }

  async function fetchBlob(url) {
    if (!url || !url.startsWith("blob:")) {
      return { ok: false, error: "Not a blob URL." };
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Blob fetch failed (${response.status}).`);
    }
    const buffer = await response.arrayBuffer();
    return {
      ok: true,
      mime: response.headers.get("content-type") || "application/octet-stream",
      bytes: Array.from(new Uint8Array(buffer))
    };
  }
})();
