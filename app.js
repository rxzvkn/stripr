const els = {
  heroHeader: document.getElementById("hero-header"),
  dropZone: document.getElementById("drop-zone"),
  fileInput: document.getElementById("file-input"),
  resultSection: document.getElementById("result-section"),
  imagePreview: document.getElementById("image-preview"),
  imageDimsBadge: document.getElementById("image-dims-badge"),
  dimsText: document.getElementById("dims-text"),
  mimeText: document.getElementById("mime-text"),
  statFile: document.getElementById("stat-file"),
  statSize: document.getElementById("stat-size"),
  statTags: document.getElementById("stat-tags"),
  statGps: document.getElementById("stat-gps"),
  statHash: document.getElementById("stat-hash"),
  copyHashBtn: document.getElementById("copy-hash-btn"),
  gpsWarning: document.getElementById("gps-warning"),
  gpsCoordsPill: document.getElementById("gps-coords-pill"),
  mapLinkPill: document.getElementById("map-link-pill"),
  downloadBtn: document.getElementById("download-btn"),
  copyJsonBtn: document.getElementById("copy-json-btn"),
  resetBtn: document.getElementById("reset-btn"),
  scrubChip: document.getElementById("scrub-chip"),
  scrubChipText: document.getElementById("scrub-chip-text"),
  groupTabs: document.getElementById("group-tabs"),
  searchInput: document.getElementById("search-input"),
  clearSearchBtn: document.getElementById("clear-search-btn"),
  viewTableBtn: document.getElementById("view-table-btn"),
  viewJsonBtn: document.getElementById("view-json-btn"),
  tableView: document.getElementById("table-view"),
  jsonContainer: document.getElementById("json-container"),
  jsonView: document.getElementById("json-view"),
  toast: document.getElementById("toast"),
  toastMsg: document.getElementById("toast-msg")
};

let state = {
  file: null,
  previewUrl: null,
  sha256: "",
  grouped: {},
  activeGroup: "ALL",
  query: "",
  viewMode: "table"
};

let toastTimer = null;

function showToast(msg) {
  els.toastMsg.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 1600);
}

async function copyText(text, label = "Copied") {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    showToast(label);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast(label);
  }
}

// Upload events
els.dropZone.addEventListener("click", () => els.fileInput.click());
els.dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    els.fileInput.click();
  }
});
els.fileInput.addEventListener("change", (e) => {
  if (e.target.files[0]) inspectFile(e.target.files[0]);
});

["dragenter", "dragover"].forEach((ev) =>
  els.dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    els.dropZone.classList.add("dragover");
  })
);
["dragleave", "drop"].forEach((ev) =>
  els.dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    els.dropZone.classList.remove("dragover");
  })
);
els.dropZone.addEventListener("drop", (e) => {
  if (e.dataTransfer.files[0]) inspectFile(e.dataTransfer.files[0]);
});

// Search
els.searchInput.addEventListener("input", (e) => {
  state.query = e.target.value.trim().toLowerCase();
  els.clearSearchBtn.classList.toggle("hidden", !state.query);
  renderInspector();
});
els.clearSearchBtn.addEventListener("click", () => {
  els.searchInput.value = "";
  state.query = "";
  els.clearSearchBtn.classList.add("hidden");
  els.searchInput.focus();
  renderInspector();
});

// View toggle
els.viewTableBtn.addEventListener("click", () => setViewMode("table"));
els.viewJsonBtn.addEventListener("click", () => setViewMode("json"));

function setViewMode(mode) {
  state.viewMode = mode;
  const isTable = mode === "table";
  els.viewTableBtn.className = isTable
    ? "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#18181b] text-zinc-100 transition-colors cursor-pointer"
    : "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer";
  els.viewJsonBtn.className = !isTable
    ? "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#18181b] text-zinc-100 transition-colors cursor-pointer"
    : "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer";

  els.tableView.classList.toggle("hidden", !isTable);
  els.jsonContainer.classList.toggle("hidden", isTable);
  renderInspector();
}

// Actions
els.copyHashBtn.addEventListener("click", () => {
  if (state.sha256) copyText(state.sha256, "Copied");
});

els.copyJsonBtn.addEventListener("click", () => {
  copyText(JSON.stringify(state.grouped, null, 2), "Copied");
});

els.resetBtn.addEventListener("click", () => {
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
  state = { file: null, previewUrl: null, sha256: "", grouped: {}, activeGroup: "ALL", query: "", viewMode: state.viewMode };
  els.searchInput.value = "";
  els.clearSearchBtn.classList.add("hidden");
  els.fileInput.value = "";
  els.imageDimsBadge.classList.add("hidden");
  els.scrubChip.classList.add("hidden");
  els.scrubChip.classList.remove("flex");
  els.gpsWarning.classList.add("hidden");
  els.gpsWarning.classList.remove("flex");
  els.resultSection.classList.add("hidden");
  els.heroHeader.classList.remove("hidden");
  els.dropZone.classList.remove("hidden");
});

els.downloadBtn.addEventListener("click", async () => {
  if (!state.file) return;
  const isJpeg = state.file.type === "image/jpeg" || /\.jpe?g$/i.test(state.file.name);

  if (isJpeg) {
    const buffer = await state.file.arrayBuffer();
    const stripped = stripJpegMetadataSegments(buffer);
    if (stripped) {
      triggerDownload(new Blob([stripped], { type: "image/jpeg" }), `clean_${state.file.name}`);
      showScrubStatus("Lossless JPEG strip");
      showToast("Downloaded");
      return;
    }
  }

  try {
    const blob = await scrubViaCanvas(state.file);
    const outName = isJpeg ? state.file.name.replace(/\.(jpe?g)$/i, ".jpg") : state.file.name;
    triggerDownload(blob, `clean_${outName}`);
    showScrubStatus("Canvas re-encoded");
    showToast("Downloaded");
  } catch {
    showScrubStatus("Export failed");
  }
});

function showScrubStatus(label) {
  els.scrubChipText.textContent = label;
  els.scrubChip.classList.remove("hidden");
  els.scrubChip.classList.add("flex");
}

// Core Inspection
async function inspectFile(file) {
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);

  state.file = file;
  state.activeGroup = "ALL";
  state.query = "";
  els.searchInput.value = "";
  els.clearSearchBtn.classList.add("hidden");
  els.scrubChip.classList.add("hidden");
  els.scrubChip.classList.remove("flex");
  els.gpsWarning.classList.add("hidden");
  els.gpsWarning.classList.remove("flex");
  els.imageDimsBadge.classList.add("hidden");

  els.heroHeader.classList.add("hidden");
  els.dropZone.classList.add("hidden");
  els.resultSection.classList.remove("hidden");

  state.previewUrl = URL.createObjectURL(file);
  els.imagePreview.onload = () => {
    if (els.imagePreview.naturalWidth && els.imagePreview.naturalHeight) {
      els.dimsText.textContent = `${els.imagePreview.naturalWidth} × ${els.imagePreview.naturalHeight} px`;
      els.mimeText.textContent = (file.type || "image").replace("image/", "").toUpperCase();
      els.imageDimsBadge.classList.remove("hidden");
    }
  };
  els.imagePreview.src = state.previewUrl;

  const sha256 = await computeSha256(file);
  state.sha256 = sha256;

  const parseOptions = {
    mergeOutput: false,
    translateKeys: true,
    reviveValues: true,
    tiff: {
      ifd0: true,
      ifd1: true,
      exif: true,
      gps: true,
      interop: true,
      makerNote: true,
      userComment: true
    },
    xmp: true,
    icc: true,
    iptc: true,
    jfif: true,
    ihdr: true
  };

  let raw = {};
  try {
    raw = (await exifr.parse(file, parseOptions)) || {};
  } catch (err) {
    raw = { parserError: { message: err?.message || String(err) } };
  }

  const grouped = {
    FILE: {
      name: file.name,
      mimeType: file.type || "unknown",
      sizeBytes: file.size,
      sizeHuman: formatBytes(file.size),
      lastModified: new Date(file.lastModified).toISOString(),
      sha256
    }
  };

  for (const [segment, value] of Object.entries(raw)) {
    if (value && typeof value === "object") {
      grouped[segment.toUpperCase()] = normalizeValue(value);
    }
  }

  state.grouped = grouped;
  renderSummary(file, sha256, grouped);
  renderTabs();
  renderInspector();
}

function renderSummary(file, sha256, grouped) {
  const totalTags = Object.values(grouped).reduce((acc, obj) => acc + Object.keys(obj || {}).length, 0);
  const gps = grouped.GPS || {};
  const hasGps = gps.latitude != null && gps.longitude != null;

  els.statFile.textContent = file.name;
  els.statFile.title = file.name;
  els.statSize.textContent = formatBytes(file.size);
  els.statTags.textContent = `${totalTags} tags`;
  els.statHash.textContent = `${sha256.slice(0, 12)}…`;
  els.statHash.title = sha256;

  if (hasGps) {
    const coords = `${Number(gps.latitude).toFixed(4)}, ${Number(gps.longitude).toFixed(4)}`;
    const url = `https://www.google.com/maps?q=${gps.latitude},${gps.longitude}`;
    els.statGps.textContent = coords;
    els.statGps.className = "block text-xs sm:text-sm font-mono font-medium text-rose-400 mt-1 truncate";

    els.gpsCoordsPill.textContent = coords;
    els.mapLinkPill.href = url;
    els.gpsWarning.classList.remove("hidden");
    els.gpsWarning.classList.add("flex");
  } else {
    els.statGps.textContent = "None";
    els.statGps.className = "block text-xs sm:text-sm font-mono font-medium text-emerald-400 mt-1 truncate";
  }
}

function renderTabs() {
  const keys = ["ALL", ...Object.keys(state.grouped)];
  els.groupTabs.innerHTML = keys.map((key) => {
    const count = key === "ALL"
      ? Object.values(state.grouped).reduce((acc, obj) => acc + Object.keys(obj || {}).length, 0)
      : Object.keys(state.grouped[key] || {}).length;
    const active = state.activeGroup === key;
    return `
      <button
        type="button"
        role="tab"
        aria-selected="${active}"
        data-group="${escapeHtml(key)}"
        class="tab-btn shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
          active
            ? "bg-white/10 text-white"
            : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04]"
        }"
      >
        <span>${escapeHtml(key)}</span>
        <span class="font-mono text-[10px] ${active ? "text-zinc-300" : "text-zinc-600"}">${count}</span>
      </button>
    `;
  }).join("");

  els.groupTabs.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeGroup = btn.dataset.group;
      renderTabs();
      renderInspector();
    });
  });
}

function getFilteredData() {
  const source = state.activeGroup === "ALL"
    ? state.grouped
    : { [state.activeGroup]: state.grouped[state.activeGroup] || {} };

  if (!state.query) return source;

  const out = {};
  for (const [section, entries] of Object.entries(source)) {
    const matched = {};
    for (const [k, v] of Object.entries(entries || {})) {
      const serialized = typeof v === "string" ? v : JSON.stringify(v);
      if (k.toLowerCase().includes(state.query) || serialized.toLowerCase().includes(state.query)) {
        matched[k] = v;
      }
    }
    if (Object.keys(matched).length) out[section] = matched;
  }
  return out;
}

function syntaxHighlightJson(obj) {
  const jsonStr = escapeHtml(JSON.stringify(obj, null, 2));
  return jsonStr.replace(
    /(&quot;(?:\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\&]|&(?!quot;))*&quot;(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      let cls = "json-number";
      if (/^&quot;/.test(match)) {
        cls = /:$/.test(match) ? "json-key" : "json-string";
      } else if (/true|false/.test(match)) {
        cls = "json-boolean";
      } else if (/null/.test(match)) {
        cls = "json-null";
      }
      return `<span class="${cls}">${match}</span>`;
    }
  );
}

function renderInspector() {
  const filtered = getFilteredData();
  els.jsonView.innerHTML = syntaxHighlightJson(filtered);

  const sections = Object.entries(filtered);
  if (!sections.length) {
    els.tableView.innerHTML = `<div class="py-12 text-center text-xs font-mono text-zinc-600">—</div>`;
    return;
  }

  els.tableView.innerHTML = sections.map(([section, entries]) => {
    const sortedEntries = Object.entries(entries || {}).sort(([a], [b]) => a.localeCompare(b));
    const rows = sortedEntries.map(([k, v]) => {
      const valStr = formatCell(v);
      return `
        <tr class="meta-row hover:bg-white/[0.025] transition-colors border-t border-white/[0.05] first:border-t-0">
          <th class="w-1/3 sm:w-[30%] py-2 px-3.5 text-left align-top font-mono text-xs text-zinc-500 font-normal break-words">${escapeHtml(k)}</th>
          <td class="py-2 px-3.5 align-top font-mono text-xs text-zinc-200 break-words">
            <div class="flex items-start justify-between gap-2">
              <span class="min-w-0 break-all">${escapeHtml(valStr)}</span>
              <button
                type="button"
                class="row-copy-btn shrink-0 p-1 rounded text-zinc-500 hover:text-white hover:bg-white/10 cursor-pointer"
                data-copy="${escapeHtml(valStr)}"
                title="Copy"
                aria-label="Copy"
              >
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                </svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    return `
      <section>
        <div class="px-3.5 py-1.5 bg-[#141418] border-b border-white/[0.05] flex items-center justify-between">
          <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-zinc-400">${escapeHtml(section)}</span>
          <span class="text-[10px] font-mono text-zinc-600">${sortedEntries.length}</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse">
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>
    `;
  }).join("");

  els.tableView.querySelectorAll(".row-copy-btn").forEach((btn) => {
    btn.addEventListener("click", () => copyText(btn.getAttribute("data-copy"), "Copied"));
  });
}

function normalizeValue(val, depth = 0) {
  if (val instanceof Date) return val.toISOString();
  if (ArrayBuffer.isView(val)) {
    const bytes = Array.from(val.slice(0, 64)).map((b) => b.toString(16).padStart(2, "0")).join(" ");
    return val.length > 64 ? `[${val.constructor.name} ${val.length} bytes: ${bytes} ...]` : `[${val.constructor.name} ${val.length} bytes: ${bytes}]`;
  }
  if (Array.isArray(val)) return val.map((item) => normalizeValue(item, depth + 1));
  if (val && typeof val === "object") {
    if (depth > 6) return "[Max depth]";
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = normalizeValue(v, depth + 1);
    return out;
  }
  return val;
}

function formatCell(v) {
  if (v === null || v === undefined) return String(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

// Removes JPEG APP1..APP15 markers (EXIF, XMP, ICC, IPTC) while keeping SOI, APP0/JFIF, SOF, DHT, DQT, SOS
function stripJpegMetadataSegments(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;

  const chunks = [bytes.slice(0, 2)];
  let i = 2;

  while (i + 1 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];

    if (marker === 0xda) { // SOS: image scan data to EOF
      chunks.push(bytes.slice(i));
      break;
    }
    if (marker === 0xd9) { // EOI
      chunks.push(bytes.slice(i, i + 2));
      break;
    }
    if (i + 3 >= bytes.length) return null;

    const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
    const segEnd = i + 2 + segLen;
    if (segLen < 2 || segEnd > bytes.length) return null;

    const isAppMetadata = marker >= 0xe1 && marker <= 0xef; // APP1..APP15
    if (!isAppMetadata) {
      chunks.push(bytes.slice(i, segEnd));
    }
    i = segEnd;
  }

  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function scrubViaCanvas(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      const mime = ["image/png", "image/webp"].includes(file.type) ? file.type : "image/jpeg";
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url);
        blob ? resolve(blob) : reject(new Error("Canvas export failed"));
      }, mime, 0.95);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image load failed"));
    };
    img.src = url;
  });
}

async function computeSha256(file) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
