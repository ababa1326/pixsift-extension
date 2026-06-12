"use strict";

importScripts("vendor/extpay.js", "shared.js");

const {
  PAYMENTS_ENABLED,
  EXTPAY_EXTENSION_ID,
  LICENSE_CACHE_KEY
} = PixSiftShared;

const extpay = ExtPay(EXTPAY_EXTENSION_ID);
extpay.startBackground();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) {
    return false;
  }

  if (message.type === "DOWNLOAD_IMAGES") {
    downloadImages(message.items || [], message.tabId)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "REFRESH_LICENSE") {
    refreshLicense()
      .then((paid) => sendResponse({ paid }))
      .catch((error) => sendResponse({ paid: false, error: error.message }));
    return true;
  }

  if (message.type === "OPEN_PAYMENT_PAGE") {
    openPaymentPage()
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  return false;
});

async function refreshLicense() {
  if (!PAYMENTS_ENABLED) {
    return true;
  }

  const client = ExtPay(EXTPAY_EXTENSION_ID);
  const user = await client.getUser();
  const paid = Boolean(user.paid);
  await chrome.storage.local.set({
    [LICENSE_CACHE_KEY]: {
      paid,
      checkedAt: Date.now()
    }
  });
  return paid;
}

async function openPaymentPage() {
  if (!PAYMENTS_ENABLED) {
    return;
  }
  const client = ExtPay(EXTPAY_EXTENSION_ID);
  await client.openPaymentPage();
}

async function downloadImages(items, tabId) {
  const failures = [];
  let completed = 0;

  await runPool(items, 4, async (item) => {
    try {
      let url = item.url;
      if (item.isBlob) {
        url = await blobUrlToDataUrl(tabId, item.url);
      }
      await chrome.downloads.download({
        url,
        filename: item.filename,
        conflictAction: "uniquify",
        saveAs: false
      });
      completed += 1;
    } catch (error) {
      failures.push({
        url: item.url,
        filename: item.filename,
        error: error.message
      });
    }
  });

  return { completed, failures };
}

async function blobUrlToDataUrl(tabId, url) {
  if (!tabId) {
    throw new Error("The source tab is unavailable for this blob image.");
  }

  const response = await chrome.tabs.sendMessage(tabId, {
    type: "PIXSIFT_FETCH_BLOB",
    url
  });

  if (!response || !response.ok || !response.bytes) {
    throw new Error(response && response.error ? response.error : "Could not read blob image.");
  }

  const bytes = new Uint8Array(response.bytes);
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return `data:${response.mime || "application/octet-stream"};base64,${btoa(binary)}`;
}

async function runPool(items, concurrency, worker) {
  let nextIndex = 0;
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        await worker(items[index], index);
      }
    }
  );
  await Promise.all(runners);
}
