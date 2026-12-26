const els = {
  dropZone: document.getElementById("drop-zone"),
  fileInput: document.getElementById("file-input"),
  browseBtn: document.getElementById("browse-btn"),
  resultSection: document.getElementById("result-section"),
  imagePreview: document.getElementById("image-preview"),
  fileSummary: document.getElementById("file-summary"),
  gpsWarning: document.getElementById("gps-warning"),
  mapLink: document.getElementById("map-link"),
  downloadBtn: document.getElementById("download-btn"),
  copyJsonBtn: document.getElementById("copy-json-btn"),
  resetBtn: document.getElementById("reset-btn"),
  scrubNote: document.getElementById("scrub-note"),
  groupTabs: document.getElementById("group-tabs"),
  searchInput: document.getElementById("search-input"),
  viewTableBtn: document.getElementById("view-table-btn"),
  viewJsonBtn: document.getElementById("view-json-btn"),
  tableView: document.getElementById("table-view"),
  jsonView: document.getElementById("json-view"),
  toast: document.getElementById("toast")
};

const state = {
  file: null,
  grouped: {},
  activeGroup: "ALL",
  query: "",
  viewMode: "table"
};

let toastTimer = null;

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 1800);
}

els.browseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  els.fileInput.click();
});
els.dropZone.addEventListener("click", () => els.fileInput.click());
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

els.searchInput.addEventListener("input", (e) => {
  state.query = e.target.value.trim().toLowerCase();
  renderInspector();
});
els.viewTableBtn.addEventListener("click", () => setViewMode("table"));
els.viewJsonBtn.addEventListener("click", () => setViewMode("json"));

els.copyJsonBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(JSON.stringify(state.grouped, null, 2));
  showToast("Copied full JSON");
});

els.resetBtn.addEventListener("click", () => {
  state.file = null;
  state.grouped = {};
  state.activeGroup = "ALL";
  state.query = "";
  els.searchInput.value = "";
  els.fileInput.value = "";
  els.resultSection.classList.add("hidden");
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
      els.scrubNote.textContent = "Lossless strip: removed JPEG APP1–APP15 segments.";
      showToast("Downloaded clean JPEG");
      return;
    }
  }

  const blob = await scrubViaCanvas(state.file);
  const outName = isJpeg ? state.file.name.replace(/\.(jpe?g)$/i, ".jpg") : state.file.name;
  triggerDownload(blob, `clean_${outName}`);
  els.scrubNote.textContent = "Canvas export: re-encoded pixels without metadata.";
  showToast("Downloaded scrubbed image");
});

function setViewMode(mode) {
  state.viewMode = mode;
  els.viewTableBtn.classList.toggle("active", mode === "table");
  els.viewJsonBtn.classList.toggle("active", mode === "json");
  els.tableView.classList.toggle("hidden", mode !== "table");
  els.jsonView.classList.toggle("hidden", mode !== "json");
  renderInspector();
}

async function inspectFile(file) {
  state.file = file;
  state.activeGroup = "ALL";
  state.query = "";
  els.searchInput.value = "";
  els.scrubNote.textContent = "";
  els.gpsWarning.classList.add("hidden");
  els.gpsWarning.classList.remove("flex");

  els.dropZone.classList.add("hidden");
  els.resultSection.classList.remove("hidden");
  els.imagePreview.src = URL.createObjectURL(file);

  const sha256 = await computeSha256(file);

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
  const gps = grouped.GPS || {};
  const hasGps = gps.latitude != null && gps.longitude != null;
  const gpsText = hasGps
    ? `${Number(gps.latitude).toFixed(5)}, ${Number(gps.longitude).toFixed(5)}`
    : "None";

  if (hasGps) {
    els.gpsWarning.classList.remove("hidden");
    els.gpsWarning.classList.add("flex");
    els.mapLink.href = `https://www.google.com/maps?q=${gps.latitude},${gps.longitude}`;
  }

  els.fileSummary.innerHTML = [
    ["File", file.name],
    ["Size", formatBytes(file.size)],
    ["GPS", gpsText],
    ["SHA-256", `${sha256.slice(0, 14)}...`]
  ]
    .map(([k, v]) => `<div class="summary-tile"><span>${escapeHtml(k)}</span><strong title="${escapeHtml(v)}">${escapeHtml(v)}</strong></div>`)
    .join("");
}

function renderTabs() {
  const keys = ["ALL", ...Object.keys(state.grouped)];
  els.groupTabs.innerHTML = keys
    .map((key) => {
      const count = key === "ALL"
        ? Object.values(state.grouped).reduce((acc, obj) => acc + Object.keys(obj || {}).length, 0)
        : Object.keys(state.grouped[key] || {}).length;
      return `<button type="button" class="tab-btn ${state.activeGroup === key ? "active" : ""}" data-group="${key}">${key} (${count})</button>`;
    })
    .join("");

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

function renderInspector() {
  const filtered = getFilteredData();
  els.jsonView.textContent = JSON.stringify(filtered, null, 2);

  const sections = Object.entries(filtered);
  if (!sections.length) {
    els.tableView.innerHTML = `<div class="text-center text-zinc-500 py-8 text-sm">No matching tags.</div>`;
    return;
  }

  els.tableView.innerHTML = sections
    .map(([section, entries]) => {
      const rows = Object.entries(entries || {})
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => {
          const text = formatCell(v);
          return `
            <tr>
              <th>${escapeHtml(k)}</th>
              <td>
                <span>${escapeHtml(text)}</span>
                <button type="button" class="copy-row-btn" data-copy="${escapeHtml(text)}">copy</button>
              </td>
            </tr>
          `;
        })
        .join("");
      return `
        <div>
          <div class="section-heading">${escapeHtml(section)}</div>
          <table class="meta-table"><tbody>${rows}</tbody></table>
        </div>
      `;
    })
    .join("");

  els.tableView.querySelectorAll(".copy-row-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(btn.dataset.copy || "");
      showToast("Copied value");
    });
  });
}

function normalizeValue(val, depth = 0) {
  if (val instanceof Date) return val.toISOString();
  if (ArrayBuffer.isView(val)) {
    const bytes = Array.from(val.slice(0, 64)).map((b) => b.toString(16).padStart(2, "0")).join(" ");
    return val.length > 64 ? `[${val.constructor.name} ${val.length}B: ${bytes} ...]` : `[${val.constructor.name} ${val.length}B: ${bytes}]`;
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

function stripJpegMetadataSegments(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;

  const chunks = [bytes.slice(0, 2)];
  let i = 2;

  while (i + 1 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];

    if (marker === 0xda) {
      chunks.push(bytes.slice(i));
      break;
    }
    if (marker === 0xd9) {
      chunks.push(bytes.slice(i, i + 2));
      break;
    }
    if (i + 3 >= bytes.length) return null;

    const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
    const segEnd = i + 2 + segLen;
    if (segLen < 2 || segEnd > bytes.length) return null;

    if (marker < 0xe1 || marker > 0xef) {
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
