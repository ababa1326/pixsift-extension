"use strict";

const {
  PAYMENTS_ENABLED,
  FREE_DOWNLOAD_LIMIT,
  isPro
} = PixSiftShared;

const state = {
  tab: null,
  page: null,
  images: [],
  selected: new Set(),
  visible: [],
  namingPattern: "{site}-{index}-{name}",
  includeSubfolder: true,
  zipController: null
};

const elements = {};

document.addEventListener("DOMContentLoaded", initialize);
chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === "PIXSIFT_DIMENSIONS") {
    updateDimensions(message);
  }
});

async function initialize() {
  cacheElements();
  bindEvents();
  await restorePreferences();
  await updateProStatus();
  await scanActiveTab();
}

function cacheElements() {
  for (const id of [
    "resultSummary",
    "rescanButton",
    "statusState",
    "workspace",
    "selectAllButton",
    "selectNoneButton",
    "selectedCount",
    "filtersButton",
    "namingButton",
    "zipButton",
    "downloadButton",
    "settingsButton",
    "filtersPanel",
    "namingPanel",
    "settingsPanel",
    "minWidthInput",
    "minHeightInput",
    "urlFilterInput",
    "namingInput",
    "namingPreview",
    "subfolderInput",
    "grid",
    "proStatus",
    "modalBackdrop",
    "modal",
    "modalCloseButton",
    "modalTitle",
    "modalBody",
    "modalActions",
    "progressToast",
    "progressTitle",
    "progressText",
    "progressBar",
    "cancelButton"
  ]) {
    elements[id] = document.getElementById(id);
  }
}

function bindEvents() {
  elements.rescanButton.addEventListener("click", scanActiveTab);
  elements.selectAllButton.addEventListener("click", selectAllVisible);
  elements.selectNoneButton.addEventListener("click", clearSelection);
  elements.downloadButton.addEventListener("click", handleDownload);
  elements.zipButton.addEventListener("click", handleZip);
  elements.filtersButton.addEventListener("click", () => toggleProPanel("filtersPanel", elements.filtersButton));
  elements.namingButton.addEventListener("click", () => toggleProPanel("namingPanel", elements.namingButton));
  elements.settingsButton.addEventListener("click", () => togglePanel("settingsPanel", elements.settingsButton));
  elements.modalCloseButton.addEventListener("click", closeModal);
  elements.modalBackdrop.addEventListener("click", (event) => {
    if (event.target === elements.modalBackdrop) {
      closeModal();
    }
  });
  elements.cancelButton.addEventListener("click", cancelZip);

  for (const closeButton of document.querySelectorAll(".panel-close")) {
    closeButton.addEventListener("click", () => closePanel(closeButton.dataset.panel));
  }

  for (const input of [
    elements.minWidthInput,
    elements.minHeightInput,
    elements.urlFilterInput,
    ...document.querySelectorAll(".type-filters input")
  ]) {
    input.addEventListener("input", applyFilters);
    input.addEventListener("change", applyFilters);
  }

  elements.namingInput.addEventListener("input", () => {
    state.namingPattern = elements.namingInput.value || "{site}-{index}-{name}";
    updateNamingPreview();
    savePreferences();
  });

  elements.subfolderInput.addEventListener("change", () => {
    state.includeSubfolder = elements.subfolderInput.checked;
    savePreferences();
  });

  document.addEventListener("keydown", handleGlobalKeydown);
}

async function restorePreferences() {
  const stored = await chrome.storage.local.get("pixsiftPreferences");
  const preferences = stored.pixsiftPreferences || {};
  state.namingPattern = preferences.namingPattern || state.namingPattern;
  state.includeSubfolder = preferences.includeSubfolder !== false;
  elements.namingInput.value = state.namingPattern;
  elements.subfolderInput.checked = state.includeSubfolder;
  updateNamingPreview();
}

function savePreferences() {
  chrome.storage.local.set({
    pixsiftPreferences: {
      namingPattern: state.namingPattern,
      includeSubfolder: state.includeSubfolder
    }
  });
}

async function updateProStatus() {
  const pro = await isPro();
  if (pro && !PAYMENTS_ENABLED) {
    elements.proStatus.textContent = "Pro - free during launch";
    elements.proStatus.className = "pro-pill";
    return;
  }
  if (pro) {
    elements.proStatus.textContent = "PixSift Pro";
    elements.proStatus.className = "pro-pill";
    return;
  }
  elements.proStatus.textContent = "Unlock Pro - $4.99 once";
  elements.proStatus.className = "pro-link";
  elements.proStatus.tabIndex = 0;
  elements.proStatus.addEventListener("click", showUpgradeCard);
  elements.proStatus.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      showUpgradeCard();
    }
  });
}

async function scanActiveTab() {
  showLoadingState();
  state.images = [];
  state.selected.clear();
  state.visible = [];

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.tab = tab || null;

  if (!tab || !tab.id || isRestrictedUrl(tab.url)) {
    showStatusState(
      "Restricted page",
      "Chrome does not allow extensions to scan this page. Open a regular website and try again.",
      "!"
    );
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["scanner.js"]
    });
    const response = await chrome.tabs.sendMessage(tab.id, { type: "PIXSIFT_SCAN" });
    if (!response || !response.ok) {
      throw new Error(response && response.error ? response.error : "The page did not return scan results.");
    }
    state.page = response.page;
    state.images = response.images.map((image, index) => ({
      ...image,
      id: index
    }));
    renderScanResults(response.totalCount, response.capped);
  } catch (error) {
    showStatusState(
      "Can't scan this page",
      "This page blocks extension access or is still loading. Try another tab or press Rescan.",
      "!"
    );
  }
}

function isRestrictedUrl(url = "") {
  return /^(chrome|edge|about|devtools|view-source|chrome-extension):/i.test(url) ||
    /^https:\/\/chromewebstore\.google\.com\//i.test(url) ||
    /^https:\/\/chrome\.google\.com\/webstore\//i.test(url);
}

function showLoadingState() {
  elements.workspace.hidden = true;
  elements.statusState.hidden = false;
  elements.statusState.innerHTML = [
    '<div class="spinner" aria-hidden="true"></div>',
    "<h1>Finding images</h1>",
    "<p>Scanning the live page locally.</p>"
  ].join("");
  elements.resultSummary.textContent = "Scanning page...";
}

function showStatusState(title, copy, mark) {
  elements.workspace.hidden = true;
  elements.statusState.hidden = false;
  elements.statusState.innerHTML = [
    `<div class="status-mark" aria-hidden="true">${escapeHtml(mark)}</div>`,
    `<h1>${escapeHtml(title)}</h1>`,
    `<p>${escapeHtml(copy)}</p>`
  ].join("");
  elements.resultSummary.textContent = title;
}

function renderScanResults(totalCount, capped) {
  if (!state.images.length) {
    showStatusState(
      "No images found",
      "PixSift checked images, picture sources, CSS backgrounds, and open shadow roots on this page.",
      "0"
    );
    return;
  }

  elements.statusState.hidden = true;
  elements.workspace.hidden = false;
  elements.resultSummary.textContent = capped
    ? `${totalCount} images found - showing largest 600`
    : `${totalCount} ${totalCount === 1 ? "image" : "images"} found`;
  renderGrid();
  applyFilters();
}

function renderGrid() {
  const fragment = document.createDocumentFragment();
  elements.grid.replaceChildren();

  state.images.forEach((image) => {
    const card = document.createElement("div");
    card.className = "image-card";
    card.dataset.id = String(image.id);
    card.tabIndex = 0;
    card.setAttribute("role", "option");
    card.setAttribute("aria-selected", "false");
    card.title = image.url;

    const thumbnail = document.createElement("img");
    thumbnail.src = image.url;
    thumbnail.alt = image.alt || "Page image";
    thumbnail.loading = "lazy";
    thumbnail.referrerPolicy = "no-referrer";
    thumbnail.addEventListener("error", () => {
      thumbnail.alt = "Preview unavailable";
      card.classList.add("preview-error");
    });

    const overlay = document.createElement("div");
    overlay.className = "card-overlay";
    overlay.innerHTML = [
      `<span class="dimensions">${formatDimensions(image)}</span>`,
      `<span class="format-chip">${escapeHtml(formatLabel(image.mime))}</span>`
    ].join("");

    const badge = document.createElement("span");
    badge.className = "check-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = "\u2713";

    card.append(thumbnail, overlay, badge);
    card.addEventListener("click", () => toggleSelection(image.id));
    card.addEventListener("keydown", (event) => handleCardKeydown(event, image.id));
    fragment.append(card);
  });

  elements.grid.append(fragment);
}

function applyFilters() {
  const minWidth = Number(elements.minWidthInput.value || 0);
  const minHeight = Number(elements.minHeightInput.value || 0);
  const urlText = elements.urlFilterInput.value.trim().toLowerCase();
  const types = new Set(
    Array.from(document.querySelectorAll(".type-filters input:checked"), (input) => input.value)
  );

  state.visible = [];
  for (const image of state.images) {
    const normalizedMime = image.mime.replace(/^image\//, "");
    const knownType = ["jpeg", "png", "webp", "svg+xml", "gif", "avif"].includes(normalizedMime);
    const visible =
      (image.width || 0) >= minWidth &&
      (image.height || 0) >= minHeight &&
      (!urlText || image.url.toLowerCase().includes(urlText)) &&
      (!knownType || types.has(normalizedMime));

    const card = getCard(image.id);
    card.hidden = !visible;
    if (visible) {
      state.visible.push(image.id);
    }
  }
  updateSelectionUi();
}

function toggleSelection(id) {
  if (state.selected.has(id)) {
    state.selected.delete(id);
  } else {
    state.selected.add(id);
  }
  updateSelectionUi();
}

function selectAllVisible() {
  for (const id of state.visible) {
    state.selected.add(id);
  }
  updateSelectionUi();
}

function clearSelection() {
  state.selected.clear();
  updateSelectionUi();
}

function updateSelectionUi() {
  for (const image of state.images) {
    const selected = state.selected.has(image.id);
    const card = getCard(image.id);
    card.classList.toggle("selected", selected);
    card.setAttribute("aria-selected", String(selected));
  }
  const count = state.selected.size;
  elements.selectedCount.textContent = `${count} selected`;
  elements.downloadButton.disabled = count === 0;
  elements.zipButton.disabled = count === 0;
}

function updateDimensions(message) {
  const image = state.images.find((candidate) => candidate.url === message.url);
  if (!image) {
    return;
  }
  image.width = message.width;
  image.height = message.height;
  const card = getCard(image.id);
  if (card) {
    card.querySelector(".dimensions").textContent = formatDimensions(image);
  }
  applyFilters();
}

function getCard(id) {
  return elements.grid.querySelector(`[data-id="${id}"]`);
}

function handleCardKeydown(event, id) {
  if (event.key === " ") {
    event.preventDefault();
    toggleSelection(id);
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    if (!state.selected.has(id)) {
      state.selected.add(id);
      updateSelectionUi();
    }
    handleDownload();
    return;
  }
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
    event.preventDefault();
    moveCardFocus(id, event.key);
  }
}

function moveCardFocus(currentId, key) {
  const visibleIds = state.visible;
  const index = visibleIds.indexOf(currentId);
  if (index === -1) {
    return;
  }
  const columns = 4;
  const movement = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns
  }[key];
  const nextIndex = Math.max(0, Math.min(visibleIds.length - 1, index + movement));
  getCard(visibleIds[nextIndex]).focus();
}

function handleGlobalKeydown(event) {
  if (event.key === "Escape") {
    closeModal();
    for (const panelId of ["filtersPanel", "namingPanel", "settingsPanel"]) {
      closePanel(panelId);
    }
  }
}

async function toggleProPanel(panelId, button) {
  if (!(await requirePro())) {
    return;
  }
  togglePanel(panelId, button);
}

function togglePanel(panelId, button) {
  const panel = elements[panelId];
  const opening = panel.hidden;
  for (const id of ["filtersPanel", "namingPanel", "settingsPanel"]) {
    closePanel(id);
  }
  if (opening) {
    panel.hidden = false;
    button.setAttribute("aria-pressed", "true");
    button.setAttribute("aria-expanded", "true");
  }
}

function closePanel(panelId) {
  const panel = elements[panelId];
  if (!panel) {
    return;
  }
  panel.hidden = true;
  const buttonByPanel = {
    filtersPanel: elements.filtersButton,
    namingPanel: elements.namingButton,
    settingsPanel: elements.settingsButton
  };
  const button = buttonByPanel[panelId];
  button.removeAttribute("aria-pressed");
  button.setAttribute("aria-expanded", "false");
}

async function handleDownload() {
  const selected = selectedImages();
  if (!selected.length) {
    return;
  }

  if (selected.length > FREE_DOWNLOAD_LIMIT) {
    const pro = await isPro();
    if (!pro) {
      showUpgradeCard();
      return;
    }
    if (!PAYMENTS_ENABLED) {
      const proceed = await showLaunchProCard(selected.length);
      if (!proceed) {
        return;
      }
    }
  }

  const items = selected.map((image, index) => ({
    url: image.url,
    isBlob: image.isBlob,
    filename: buildDownloadPath(image, index)
  }));

  elements.downloadButton.disabled = true;
  elements.downloadButton.textContent = "Starting...";
  try {
    const result = await chrome.runtime.sendMessage({
      type: "DOWNLOAD_IMAGES",
      tabId: state.tab.id,
      items
    });
    if (!result || !result.ok) {
      throw new Error(result && result.error ? result.error : "Downloads could not be started.");
    }
    if (result.failures.length) {
      showFailureSummary(result.failures, "Some downloads could not be started");
    }
  } catch (error) {
    showMessageModal("Download failed", error.message);
  } finally {
    elements.downloadButton.textContent = "Download";
    updateSelectionUi();
  }
}

async function handleZip() {
  const selected = selectedImages();
  if (!selected.length || !(await requirePro())) {
    return;
  }

  const granted = await ensureZipPermission();
  if (!granted) {
    return;
  }

  const controller = new AbortController();
  state.zipController = controller;
  showProgress("Building ZIP", `0 of ${selected.length} fetched`, 0);
  const zip = new JSZip();
  const failures = [];
  let completed = 0;

  try {
    await runPool(selected, 6, async (image, index) => {
      if (controller.signal.aborted) {
        throw new DOMException("ZIP creation canceled.", "AbortError");
      }
      try {
        const bytes = image.isBlob
          ? await fetchBlobFromPage(image.url)
          : await fetchWithTimeout(image.url, controller.signal);
        zip.file(buildFilename(image, index), bytes);
      } catch (error) {
        if (error.name === "AbortError" && controller.signal.aborted) {
          throw error;
        }
        failures.push({
          url: image.url,
          filename: buildDownloadPath(image, index),
          error: error.message
        });
      } finally {
        completed += 1;
        updateProgress(`Fetched ${completed} of ${selected.length}`, (completed / selected.length) * 72);
      }
    });

    if (controller.signal.aborted) {
      return;
    }

    if (Object.keys(zip.files).length === 0) {
      throw new Error("None of the selected images could be fetched for the ZIP.");
    }

    updateProgress("Compressing locally...", 78);
    const blob = await zip.generateAsync(
      { type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } },
      (metadata) => updateProgress("Compressing locally...", 78 + metadata.percent * 0.22)
    );

    if (controller.signal.aborted) {
      return;
    }

    const objectUrl = URL.createObjectURL(blob);
    await chrome.downloads.download({
      url: objectUrl,
      filename: `${sanitizePart(siteName())}-images.zip`,
      conflictAction: "uniquify",
      saveAs: false
    });
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
    updateProgress("ZIP download started", 100);

    if (failures.length) {
      await showZipFailures(failures);
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      showMessageModal("ZIP export failed", error.message);
    }
  } finally {
    state.zipController = null;
    window.setTimeout(hideProgress, 900);
  }
}

async function ensureZipPermission() {
  const hasPermission = await chrome.permissions.contains({ origins: ["<all_urls>"] });
  if (hasPermission) {
    return true;
  }

  const accepted = await showConfirmModal(
    "Allow ZIP access?",
    "To build a ZIP, PixSift must fetch the exact image files you selected, including files hosted on other domains. This optional access is requested only now; regular downloads do not need it.",
    "Allow and continue"
  );
  if (!accepted) {
    return false;
  }
  return chrome.permissions.request({ origins: ["<all_urls>"] });
}

async function fetchWithTimeout(url, parentSignal) {
  const timeoutController = new AbortController();
  const timeout = window.setTimeout(() => timeoutController.abort(), 20000);
  const abortFromParent = () => timeoutController.abort();
  parentSignal.addEventListener("abort", abortFromParent, { once: true });
  try {
    const response = await fetch(url, {
      signal: timeoutController.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer"
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.arrayBuffer();
  } finally {
    window.clearTimeout(timeout);
    parentSignal.removeEventListener("abort", abortFromParent);
  }
}

async function fetchBlobFromPage(url) {
  const response = await chrome.tabs.sendMessage(state.tab.id, {
    type: "PIXSIFT_FETCH_BLOB",
    url
  });
  if (!response || !response.ok || !response.bytes) {
    throw new Error(response && response.error ? response.error : "Could not read blob image.");
  }
  return new Uint8Array(response.bytes);
}

function cancelZip() {
  if (state.zipController) {
    state.zipController.abort();
    updateProgress("Canceled", 0);
  }
}

async function showZipFailures(failures) {
  const downloadFallback = await showConfirmModal(
    `${failures.length} ${failures.length === 1 ? "image was" : "images were"} skipped`,
    "Those servers did not allow PixSift to fetch the files for ZIP creation. The ZIP contains every successful item. Download the failed items individually instead?",
    "Download failed items"
  );
  if (!downloadFallback) {
    return;
  }
  const response = await chrome.runtime.sendMessage({
    type: "DOWNLOAD_IMAGES",
    tabId: state.tab.id,
    items: failures.map(({ url, filename }) => ({
      url,
      filename,
      isBlob: url.startsWith("blob:")
    }))
  });
  if (!response || !response.ok || response.failures.length) {
    showFailureSummary(response && response.failures ? response.failures : failures, "Some fallback downloads failed");
  }
}

function selectedImages() {
  return state.images.filter((image) => state.selected.has(image.id));
}

function buildDownloadPath(image, index) {
  const filename = buildFilename(image, index);
  return state.includeSubfolder
    ? `PixSift/${sanitizePart(siteName())}/${filename}`
    : filename;
}

function buildFilename(image, index) {
  const tokens = {
    site: siteName(),
    index: String(index + 1).padStart(3, "0"),
    name: sourceName(image.url),
    date: new Date().toISOString().slice(0, 10)
  };
  let base = state.namingPattern || "{site}-{index}-{name}";
  for (const [token, value] of Object.entries(tokens)) {
    base = base.replaceAll(`{${token}}`, value);
  }
  base = sanitizePart(base) || `image-${tokens.index}`;
  return `${base}.${extensionFor(image)}`;
}

function siteName() {
  const hostname = (state.page && state.page.hostname) || "page";
  return hostname.replace(/^www\./i, "") || "page";
}

function sourceName(url) {
  try {
    const pathname = new URL(url).pathname;
    const lastPart = decodeURIComponent(pathname.split("/").filter(Boolean).pop() || "image");
    return lastPart.replace(/\.[a-z0-9]+$/i, "") || "image";
  } catch (error) {
    return "image";
  }
}

function extensionFor(image) {
  const byMime = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/svg+xml": "svg",
    "image/gif": "gif",
    "image/avif": "avif",
    "image/bmp": "bmp",
    "image/x-icon": "ico"
  };
  if (byMime[image.mime]) {
    return byMime[image.mime];
  }
  try {
    const match = new URL(image.url).pathname.match(/\.([a-z0-9]{2,5})$/i);
    return match ? match[1].toLowerCase() : "jpg";
  } catch (error) {
    return "jpg";
  }
}

function sanitizePart(value) {
  return String(value)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.\s-]+|[.\s-]+$/g, "")
    .slice(0, 120);
}

function updateNamingPreview() {
  const sample = {
    url: "https://example.com/photos/image.jpg",
    mime: "image/jpeg"
  };
  const oldPage = state.page;
  state.page = state.page || { hostname: "example.com" };
  elements.namingPreview.textContent = buildFilename(sample, 0);
  state.page = oldPage;
}

async function requirePro() {
  const pro = await isPro();
  if (!pro) {
    showUpgradeCard();
  }
  return pro;
}

function showUpgradeCard() {
  showModal(
    "PixSift Pro",
    "<p><strong>PixSift Pro - $4.99 once.</strong> No subscription.</p><p>Filters, ZIP export, naming patterns, unlimited bulk.</p>",
    [
      { label: "Not now", style: "button-secondary", value: false },
      {
        label: "Unlock Pro",
        style: "button-primary",
        value: true,
        action: () => chrome.runtime.sendMessage({ type: "OPEN_PAYMENT_PAGE" })
      }
    ]
  );
}

function showLaunchProCard(count) {
  return showConfirmModal(
    "Pro is free during launch",
    `${count} images exceeds the future free limit of ${FREE_DOWNLOAD_LIMIT}. All Pro features are currently unlocked, so this download can continue at no charge.`,
    "Continue download"
  );
}

function showFailureSummary(failures, title) {
  const names = failures.slice(0, 5).map((failure) => `<li>${escapeHtml(failure.filename)}</li>`).join("");
  const extra = failures.length > 5 ? `<p>And ${failures.length - 5} more.</p>` : "";
  showModal(title, `<p>The source page or browser rejected these files:</p><ul>${names}</ul>${extra}`, [
    { label: "Close", style: "button-primary", value: true }
  ]);
}

function showMessageModal(title, message) {
  showModal(title, `<p>${escapeHtml(message)}</p>`, [
    { label: "Close", style: "button-primary", value: true }
  ]);
}

function showConfirmModal(title, message, confirmLabel) {
  return new Promise((resolve) => {
    showModal(title, `<p>${escapeHtml(message)}</p>`, [
      { label: "Cancel", style: "button-secondary", value: false },
      { label: confirmLabel, style: "button-primary", value: true }
    ], resolve);
  });
}

function showModal(title, bodyHtml, actions, resolver = null) {
  elements.modalTitle.textContent = title;
  elements.modalBody.innerHTML = bodyHtml;
  elements.modalActions.replaceChildren();

  for (const action of actions) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `button ${action.style}`;
    button.textContent = action.label;
    button.addEventListener("click", async () => {
      if (action.action) {
        await action.action();
      }
      elements.modalBackdrop._resolver = null;
      closeModal();
      if (resolver) {
        resolver(action.value);
      }
    });
    elements.modalActions.append(button);
  }

  elements.modalBackdrop.hidden = false;
  elements.modalActions.lastElementChild.focus();
  elements.modalBackdrop.dataset.hasResolver = resolver ? "true" : "false";
  elements.modalBackdrop._resolver = resolver;
}

function closeModal() {
  if (elements.modalBackdrop.hidden) {
    return;
  }
  const resolver = elements.modalBackdrop._resolver;
  elements.modalBackdrop.hidden = true;
  elements.modalBackdrop._resolver = null;
  if (resolver) {
    resolver(false);
  }
}

function showProgress(title, copy, percent) {
  elements.progressToast.hidden = false;
  elements.progressTitle.textContent = title;
  updateProgress(copy, percent);
}

function updateProgress(copy, percent) {
  elements.progressText.textContent = copy;
  elements.progressBar.value = Math.max(0, Math.min(100, percent));
}

function hideProgress() {
  elements.progressToast.hidden = true;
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

function formatDimensions(image) {
  return image.width && image.height ? `${image.width} x ${image.height}` : "Size pending";
}

function formatLabel(mime) {
  return (mime || "image")
    .replace("image/", "")
    .replace("jpeg", "jpg")
    .replace("svg+xml", "svg");
}

function escapeHtml(value) {
  const span = document.createElement("span");
  span.textContent = String(value);
  return span.innerHTML;
}
