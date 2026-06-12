(function (root) {
  "use strict";

  const PAYMENTS_ENABLED = false;
  const EXTPAY_EXTENSION_ID = "pixsift";
  const FREE_DOWNLOAD_LIMIT = 25;
  const LICENSE_CACHE_KEY = "pixsiftLicense";
  const LICENSE_CACHE_MS = 6 * 60 * 60 * 1000;

  async function readCachedLicense() {
    const result = await chrome.storage.local.get(LICENSE_CACHE_KEY);
    return result[LICENSE_CACHE_KEY] || null;
  }

  async function isPro(options = {}) {
    if (!PAYMENTS_ENABLED) {
      return true;
    }

    const cached = await readCachedLicense();
    const fresh = cached && Date.now() - cached.checkedAt < LICENSE_CACHE_MS;
    if (fresh && !options.forceRefresh) {
      return Boolean(cached.paid);
    }

    try {
      const response = await chrome.runtime.sendMessage({ type: "REFRESH_LICENSE" });
      return Boolean(response && response.paid);
    } catch (error) {
      return Boolean(cached && cached.paid);
    }
  }

  root.PixSiftShared = Object.freeze({
    PAYMENTS_ENABLED,
    EXTPAY_EXTENSION_ID,
    FREE_DOWNLOAD_LIMIT,
    LICENSE_CACHE_KEY,
    LICENSE_CACHE_MS,
    isPro
  });
})(globalThis);
