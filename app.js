"use strict";

const PAGE_SIZE = 8;
const FAILURE_MODES = [
  { key: "TWF", name: "Tool wear failure" },
  { key: "HDF", name: "Heat dissipation failure" },
  { key: "PWF", name: "Power failure" },
  { key: "OSF", name: "Overstrain failure" },
  { key: "RNF", name: "Random failure" },
];

const state = {
  rows: [],
  page: 0,
  alertPage: 0,
  slide: "overview",
};

const elements = {
  alertNavCount: document.querySelector("#alertNavCount"),
  alertPageLabel: document.querySelector("#alertPageLabel"),
  alertResultsCount: document.querySelector("#alertResultsCount"),
  alertSearch: document.querySelector("#alertSearch"),
  alertSummaryCount: document.querySelector("#alertSummaryCount"),
  alertTableBody: document.querySelector("#alertTableBody"),
  avgWear: document.querySelector("#avgWear"),
  breadcrumbCurrent: document.querySelector("#breadcrumbCurrent"),
  datasetStatus: document.querySelector("#datasetStatus"),
  failureCount: document.querySelector("#failureCount"),
  failureRate: document.querySelector("#failureRate"),
  fileInput: document.querySelector("#fileInput"),
  fleetResultsCount: document.querySelector("#fleetResultsCount"),
  fleetSearch: document.querySelector("#fleetSearch"),
  fleetTableBody: document.querySelector("#fleetTableBody"),
  healthFailureCount: document.querySelector("#healthFailureCount"),
  healthRing: document.querySelector("#healthRing"),
  healthyCount: document.querySelector("#healthyCount"),
  healthyPercent: document.querySelector("#healthyPercent"),
  machineCount: document.querySelector("#machineCount"),
  modeFilter: document.querySelector("#modeFilter"),
  nextAlertPage: document.querySelector("#nextAlertPage"),
  nextPage: document.querySelector("#nextPage"),
  overviewTableBody: document.querySelector("#overviewTableBody"),
  overviewTableCount: document.querySelector("#overviewTableCount"),
  pageLabel: document.querySelector("#pageLabel"),
  previousAlertPage: document.querySelector("#previousAlertPage"),
  previousPage: document.querySelector("#previousPage"),
  statusFilter: document.querySelector("#statusFilter"),
  tableContext: document.querySelector("#tableContext"),
  toastRegion: document.querySelector("#toastRegion"),
  typeBars: document.querySelector("#typeBars"),
  typeFilter: document.querySelector("#typeFilter"),
};

function parseCsv(text) {
  const records = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted && character === '"' && text[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) records.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) records.push(row);
  }

  if (quoted) throw new Error("The CSV contains an unterminated quoted field.");
  if (records.length < 2) throw new Error("The CSV has no machine records.");

  const headers = records[0].map((header) => header.trim().replace(/^\uFEFF/, ""));
  const required = [
    "Product ID",
    "Type",
    "Air temperature [K]",
    "Process temperature [K]",
    "Rotational speed [rpm]",
    "Torque [Nm]",
    "Tool wear [min]",
    "Machine failure",
    ...FAILURE_MODES.map((mode) => mode.key),
  ];
  const missing = required.filter((header) => !headers.includes(header));
  if (missing.length) throw new Error(`Missing required CSV columns: ${missing.join(", ")}.`);

  const indexByName = new Map(headers.map((header, index) => [header, index]));
  const rows = records.slice(1).map((cells, rowIndex) => {
    const value = (key) => (cells[indexByName.get(key)] ?? "").trim();
    const number = (key) => {
      const raw = value(key);
      const parsed = Number(raw);
      if (raw === "" || !Number.isFinite(parsed)) {
        throw new Error(`Invalid ${key} value on CSV record ${rowIndex + 2}.`);
      }
      return parsed;
    };
    const type = value("Type");
    const id = value("Product ID");
    const failure = number("Machine failure");
    const modes = Object.fromEntries(FAILURE_MODES.map((mode) => [mode.key, number(mode.key)]));
    if (!id || !["L", "M", "H"].includes(type) || ![0, 1].includes(failure)
      || Object.values(modes).some((mode) => ![0, 1].includes(mode))) {
      throw new Error(`Invalid machine ID, type, or binary failure label on CSV record ${rowIndex + 2}.`);
    }
    return {
      id,
      type,
      airTemp: number("Air temperature [K]"),
      processTemp: number("Process temperature [K]"),
      speed: number("Rotational speed [rpm]"),
      torque: number("Torque [Nm]"),
      wear: number("Tool wear [min]"),
      failure,
      modes,
    };
  });

  if (rows.length === 0) throw new Error("The CSV has no machine records.");
  return rows;
}

function formatNumber(value, decimals = 0) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(value);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function showToast(message, kind = "") {
  const toast = document.createElement("div");
  toast.className = `toast ${kind ? `is-${kind}` : ""}`.trim();
  toast.textContent = message;
  elements.toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 4800);
}

function machineRow(row, showMode = false) {
  const status = row.failure
    ? '<span class="status-pill failure">Failure recorded</span>'
    : '<span class="status-pill healthy">No failure</span>';
  const modeCell = showMode
    ? `<td>${escapeHtml(FAILURE_MODES.filter((mode) => row.modes[mode.key]).map((mode) => mode.key).join(", ") || "Not specified")}</td>`
    : `<td>${status}</td>`;
  return `<tr>
    <td class="machine-name">${escapeHtml(row.id)}</td>
    <td><span class="type-pill type-${row.type}">${row.type}</span></td>
    <td>${formatNumber(row.airTemp, 1)} K</td>
    <td>${formatNumber(row.processTemp, 1)} K</td>
    <td>${formatNumber(row.speed)} rpm</td>
    <td>${formatNumber(row.torque, 1)} Nm</td>
    <td>${formatNumber(row.wear)} min</td>
    ${modeCell}
  </tr>`;
}

function renderModeChart(target, modeCounts) {
  const maximum = Math.max(...Object.values(modeCounts), 1);
  target.innerHTML = FAILURE_MODES.map((mode) => {
    const count = modeCounts[mode.key];
    return `<div class="mode-row"><span class="mode-name">${mode.name}</span><div class="mode-track" aria-label="${mode.name}: ${count} records"><div class="mode-fill" style="width:${(count / maximum) * 100}%"></div></div><span class="mode-value">${formatNumber(count)}</span></div>`;
  }).join("");
}

function renderOverview() {
  const total = state.rows.length;
  const failures = state.rows.filter((row) => row.failure).length;
  const healthy = total - failures;
  const healthyRate = total ? (healthy / total) * 100 : 0;
  const wear = state.rows.reduce((sum, row) => sum + row.wear, 0) / total;
  const modeCounts = Object.fromEntries(FAILURE_MODES.map((mode) => [
    mode.key,
    state.rows.reduce((sum, row) => sum + row.modes[mode.key], 0),
  ]));
  const typeCounts = Object.fromEntries(["L", "M", "H"].map((type) => [
    type,
    state.rows.filter((row) => row.type === type).length,
  ]));

  elements.machineCount.textContent = formatNumber(total);
  elements.failureCount.textContent = formatNumber(failures);
  elements.failureRate.textContent = `${((failures / total) * 100).toFixed(2)}%`;
  elements.avgWear.innerHTML = `${formatNumber(wear, 1)}<small> min</small>`;
  elements.healthyPercent.textContent = `${healthyRate.toFixed(1)}%`;
  elements.healthRing.style.setProperty("--health", `${healthyRate * 3.6}deg`);
  elements.healthyCount.textContent = formatNumber(healthy);
  elements.healthFailureCount.textContent = formatNumber(failures);
  elements.alertNavCount.textContent = formatNumber(failures);
  elements.alertSummaryCount.textContent = formatNumber(failures);
  elements.typeBars.innerHTML = ["L", "M", "H"].map((type) => `
    <div class="type-bar-item"><span>${type}</span><div class="type-bar-track"><div class="type-bar-fill" style="width:${(typeCounts[type] / total) * 100}%"></div></div><span class="type-bar-count">${formatNumber(typeCounts[type])}</span></div>
  `).join("");
  renderModeChart(document.querySelector("#modeChart"), modeCounts);
  renderModeChart(document.querySelector("#insightModeChart"), modeCounts);
  renderTypeRates(typeCounts);
  renderSensorAverages();

  const recentRows = state.rows.slice(0, 6);
  elements.overviewTableBody.innerHTML = recentRows.map((row) => machineRow(row)).join("");
  elements.overviewTableCount.textContent = `${formatNumber(total)} machines`;
  elements.tableContext.textContent = `${formatNumber(total)} records loaded`;
  ["L", "M", "H"].forEach((type) => {
    document.querySelector(`#fleetType${type}`).textContent = formatNumber(typeCounts[type]);
  });
  document.querySelector("#fleetTotal").textContent = formatNumber(total);
  renderFleet();
  renderAlerts();
}

function renderTypeRates(typeCounts) {
  const container = document.querySelector("#typeRateChart");
  container.innerHTML = ["L", "M", "H"].map((type) => {
    const rows = state.rows.filter((row) => row.type === type);
    const count = rows.filter((row) => row.failure).length;
    const rate = rows.length ? (count / rows.length) * 100 : 0;
    return `<div class="rate-row"><span class="type-pill type-${type}">${type}</span><div class="rate-track" aria-label="Type ${type}: ${rate.toFixed(2)} percent failure rate"><div class="rate-fill" style="width:${rate}%"></div></div><span class="rate-value">${rate.toFixed(2)}%<span class="rate-count">${formatNumber(count)} / ${formatNumber(typeCounts[type])} records</span></span></div>`;
  }).join("");
}

function renderSensorAverages() {
  const readings = [
    ["Air temperature", "airTemp", "K", 1],
    ["Process temperature", "processTemp", "K", 1],
    ["Rotational speed", "speed", "rpm", 0],
    ["Torque", "torque", "Nm", 1],
    ["Tool wear", "wear", "min", 1],
  ];
  document.querySelector("#sensorAverages").innerHTML = readings.map(([label, key, unit, decimals]) => {
    const average = state.rows.reduce((sum, row) => sum + row[key], 0) / state.rows.length;
    return `<div class="sensor-row"><span>${label}</span><strong>${formatNumber(average, decimals)} ${unit}</strong></div>`;
  }).join("");
}

function filteredFleetRows() {
  const query = elements.fleetSearch.value.trim().toLowerCase();
  const status = elements.statusFilter.value;
  const type = elements.typeFilter.value;
  return state.rows.filter((row) =>
    row.id.toLowerCase().includes(query)
    && (status === "all" || (status === "failure" ? row.failure === 1 : row.failure === 0))
    && (type === "all" || row.type === type),
  );
}

function renderFleet() {
  const rows = filteredFleetRows();
  const pageCount = Math.ceil(rows.length / PAGE_SIZE);
  state.page = Math.min(state.page, Math.max(0, pageCount - 1));
  const currentPage = rows.slice(state.page * PAGE_SIZE, (state.page + 1) * PAGE_SIZE);
  elements.fleetTableBody.innerHTML = currentPage.length
    ? currentPage.map((row) => machineRow(row)).join("")
    : '<tr><td class="empty-table" colspan="8">No machines match these filters.</td></tr>';
  elements.fleetResultsCount.textContent = `${formatNumber(rows.length)} machine${rows.length === 1 ? "" : "s"}`;
  elements.pageLabel.textContent = `Page ${pageCount ? state.page + 1 : 0} of ${pageCount}`;
  elements.previousPage.disabled = state.page === 0;
  elements.nextPage.disabled = pageCount === 0 || state.page >= pageCount - 1;
}

function filteredAlerts() {
  const query = elements.alertSearch.value.trim().toLowerCase();
  const mode = elements.modeFilter.value;
  return state.rows.filter((row) => row.failure && row.id.toLowerCase().includes(query))
    .filter((row) => mode === "all" || row.modes[mode] === 1);
}

function renderAlerts() {
  const rows = filteredAlerts();
  const pageCount = Math.ceil(rows.length / PAGE_SIZE);
  state.alertPage = Math.min(state.alertPage, Math.max(0, pageCount - 1));
  const currentPage = rows.slice(state.alertPage * PAGE_SIZE, (state.alertPage + 1) * PAGE_SIZE);
  elements.alertTableBody.innerHTML = currentPage.length
    ? currentPage.map((row) => machineRow(row, true)).join("")
    : '<tr><td class="empty-table" colspan="8">No failure records match these filters.</td></tr>';
  elements.alertResultsCount.textContent = `${formatNumber(rows.length)} record${rows.length === 1 ? "" : "s"}`;
  elements.alertPageLabel.textContent = `Page ${pageCount ? state.alertPage + 1 : 0} of ${pageCount}`;
  elements.previousAlertPage.disabled = state.alertPage === 0;
  elements.nextAlertPage.disabled = pageCount === 0 || state.alertPage >= pageCount - 1;
}

function useRows(rows, label) {
  state.rows = rows;
  state.page = 0;
  state.alertPage = 0;
  elements.datasetStatus.innerHTML = `<span class="status-dot"></span> ${escapeHtml(label)}`;
  elements.datasetStatus.classList.add("is-loaded");
  renderOverview();
}

function setSlide(slideName) {
  const name = ["overview", "fleet", "insights", "alerts"].includes(slideName) ? slideName : "overview";
  state.slide = name;
  document.querySelectorAll(".slide").forEach((slide) => {
    const visible = slide.id === `slide-${name}`;
    slide.hidden = !visible;
    slide.classList.toggle("is-visible", visible);
  });
  document.querySelectorAll(".nav-item").forEach((item) => {
    const active = item.dataset.slide === name;
    item.classList.toggle("is-active", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  const heading = document.querySelector(`#slide-${name} h1`);
  elements.breadcrumbCurrent.textContent = heading ? heading.textContent.trim().replace(/\s+✳$/, "") : "Overview";
  document.title = `Forge — ${elements.breadcrumbCurrent.textContent}`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelector("#snapshotDate").textContent = new Intl.DateTimeFormat("en", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
}).format(new Date()).toUpperCase();

async function importFile(file) {
  if (!file) return;
  try {
    const rows = parseCsv(await file.text());
    useRows(rows, `${file.name} loaded`);
    showToast(`Loaded ${formatNumber(rows.length)} machine records.`, "success");
  } catch (error) {
    showToast(error instanceof Error ? error.message : "Could not read the selected CSV.", "error");
  } finally {
    elements.fileInput.value = "";
  }
}

async function loadProjectDataset() {
  try {
    const response = await fetch("./ai4i_predictive_maintenance.csv");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const rows = parseCsv(await response.text());
    useRows(rows, "Project dataset loaded");
  } catch (error) {
    elements.datasetStatus.innerHTML = '<span class="status-dot"></span> Dataset not loaded';
    showToast("Could not auto-load the project CSV. Choose Import data or open this page through a local web server.", "error");
  }
}

document.querySelectorAll(".nav-item").forEach((item) => {
  item.addEventListener("click", () => setSlide(item.dataset.slide));
});
document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", () => setSlide(button.dataset.go));
});
document.querySelector("#importButton").addEventListener("click", () => elements.fileInput.click());
elements.fileInput.addEventListener("change", () => importFile(elements.fileInput.files[0]));
document.querySelector("#refreshButton").addEventListener("click", loadProjectDataset);
elements.fleetSearch.addEventListener("input", () => { state.page = 0; renderFleet(); });
elements.statusFilter.addEventListener("change", () => { state.page = 0; renderFleet(); });
elements.typeFilter.addEventListener("change", () => { state.page = 0; renderFleet(); });
elements.alertSearch.addEventListener("input", () => { state.alertPage = 0; renderAlerts(); });
elements.modeFilter.addEventListener("change", () => { state.alertPage = 0; renderAlerts(); });
elements.previousPage.addEventListener("click", () => { state.page -= 1; renderFleet(); });
elements.nextPage.addEventListener("click", () => { state.page += 1; renderFleet(); });
elements.previousAlertPage.addEventListener("click", () => { state.alertPage -= 1; renderAlerts(); });
elements.nextAlertPage.addEventListener("click", () => { state.alertPage += 1; renderAlerts(); });

loadProjectDataset();
