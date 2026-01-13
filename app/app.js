const uploadInput = document.getElementById("fit-upload");
const parseStatus = document.getElementById("parse-status");
const parseError = document.getElementById("parse-error");
const statusPill = document.getElementById("status-pill");
const applyEditsButton = document.getElementById("apply-edits");
const downloadButton = document.getElementById("download-json");

const summaryDevice = document.getElementById("summary-device");
const summarySport = document.getElementById("summary-sport");
const summaryStart = document.getElementById("summary-start");
const summaryTime = document.getElementById("summary-time");
const summaryDistance = document.getElementById("summary-distance");
const summaryPool = document.getElementById("summary-pool");

const editStart = document.getElementById("edit-start");
const editPool = document.getElementById("edit-pool");
const trimStartInput = document.getElementById("trim-start");
const trimEndInput = document.getElementById("trim-end");

const hrPill = document.getElementById("pill-hr");
const strokePill = document.getElementById("pill-stroke");

let rawFit = null;
let records = [];
let sessions = [];
let deviceInfo = [];
let currentEdits = {
  startTime: null,
  poolLength: null,
  trimStart: 0,
  trimEnd: 0,
};

let hrChart = null;
let cadenceChart = null;

const formatDuration = (seconds) => {
  if (!Number.isFinite(seconds)) return "—";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const parts = [hrs, mins, secs].map((value) => String(value).padStart(2, "0"));
  return `${parts[0]}:${parts[1]}:${parts[2]}`;
};

const toLocalInputValue = (date) => {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
};

const buildChart = (ctx, label, data, color) =>
  new Chart(ctx, {
    type: "line",
    data: {
      datasets: [
        {
          label,
          data,
          borderColor: color,
          backgroundColor: `${color}33`,
          fill: true,
          pointRadius: 0,
          tension: 0.3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          type: "time",
          time: {
            unit: "minute",
          },
          ticks: {
            color: "#5b677a",
          },
        },
        y: {
          ticks: {
            color: "#5b677a",
          },
        },
      },
      plugins: {
        legend: {
          display: false,
        },
      },
    },
  });

const updatePills = (filteredRecords) => {
  const hrPoints = filteredRecords.filter((record) => Number.isFinite(record.heart_rate)).length;
  const strokePoints = filteredRecords.filter((record) =>
    Number.isFinite(record.stroke_cadence),
  ).length;
  hrPill.textContent = `HR points: ${hrPoints}`;
  strokePill.textContent = `Stroke cadence: ${strokePoints}`;
};

const updateCharts = (filteredRecords) => {
  const hrData = filteredRecords
    .filter((record) => Number.isFinite(record.heart_rate))
    .map((record) => ({
      x: new Date(record.timestamp),
      y: record.heart_rate,
    }));

  const cadenceData = filteredRecords
    .filter((record) => Number.isFinite(record.stroke_cadence))
    .map((record) => ({
      x: new Date(record.timestamp),
      y: record.stroke_cadence,
    }));

  if (hrChart) hrChart.destroy();
  if (cadenceChart) cadenceChart.destroy();

  hrChart = buildChart(document.getElementById("hr-chart"), "Heart Rate", hrData, "#1c6ef2");
  cadenceChart = buildChart(
    document.getElementById("cadence-chart"),
    "Stroke Cadence",
    cadenceData,
    "#10b981",
  );

  updatePills(filteredRecords);
};

const getTrimWindow = () => {
  const maxDuration = Number(trimEndInput.max) || 0;
  const start = Math.min(Number(trimStartInput.value), maxDuration);
  const end = Math.min(Number(trimEndInput.value), maxDuration);
  return {
    start: Math.min(start, end),
    end: Math.max(start, end),
  };
};

const getAdjustedRecords = () => {
  if (!records.length) return [];
  const baseStart = new Date(records[0].timestamp).getTime();
  const desiredStart = currentEdits.startTime ? currentEdits.startTime.getTime() : baseStart;
  const delta = desiredStart - baseStart;

  return records.map((record) => ({
    ...record,
    timestamp: new Date(record.timestamp).getTime() + delta,
  }));
};

const applyEdits = () => {
  if (!records.length) return;
  const { start, end } = getTrimWindow();

  currentEdits.startTime = editStart.value ? new Date(editStart.value) : null;
  currentEdits.poolLength = editPool.value ? Number(editPool.value) : null;
  currentEdits.trimStart = start;
  currentEdits.trimEnd = end;

  const adjustedRecords = getAdjustedRecords();
  const filteredRecords = adjustedRecords.filter((record) => {
    const offset = (record.timestamp - adjustedRecords[0].timestamp) / 1000;
    return offset >= start && offset <= end;
  });

  updateSummary(filteredRecords);
  updateCharts(filteredRecords);
  downloadButton.disabled = false;
};

const updateSummary = (filteredRecords) => {
  const session = sessions[0] || {};
  const device = deviceInfo[0] || {};
  const totalSeconds = filteredRecords.length
    ? (filteredRecords[filteredRecords.length - 1].timestamp - filteredRecords[0].timestamp) / 1000
    : 0;
  const totalDistance = filteredRecords.length
    ? filteredRecords[filteredRecords.length - 1].distance || 0
    : 0;

  summaryDevice.textContent = device.product_name || device.manufacturer || "Unknown";
  summarySport.textContent = session.sport || "swim";
  summaryStart.textContent = currentEdits.startTime
    ? currentEdits.startTime.toLocaleString()
    : session.start_time
      ? new Date(session.start_time).toLocaleString()
      : "—";
  summaryTime.textContent = formatDuration(totalSeconds);
  summaryDistance.textContent = totalDistance ? `${(totalDistance / 1000).toFixed(2)} km` : "—";
  summaryPool.textContent = currentEdits.poolLength
    ? `${currentEdits.poolLength} m`
    : session.pool_length
      ? `${session.pool_length} m`
      : "—";
};

const buildExportPayload = () => ({
  file: rawFit?.file_name || "uploaded.fit",
  edits: currentEdits,
  derivedSummary: {
    trimWindowSeconds: {
      start: currentEdits.trimStart,
      end: currentEdits.trimEnd,
    },
    device: summaryDevice.textContent,
    sport: summarySport.textContent,
    start: summaryStart.textContent,
    totalTime: summaryTime.textContent,
    totalDistance: summaryDistance.textContent,
    poolLength: summaryPool.textContent,
  },
});

const downloadJson = () => {
  const payload = JSON.stringify(buildExportPayload(), null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "fit-edits.json";
  anchor.click();
  URL.revokeObjectURL(url);
};

const handleFitFile = (file) => {
  parseError.hidden = true;
  parseStatus.textContent = "Parsing file...";
  statusPill.textContent = "Parsing FIT file";

  const reader = new FileReader();
  reader.onload = (event) => {
    const content = event.target.result;
    const parser = new FitParser({
      force: true,
      speedUnit: "m/s",
      lengthUnit: "m",
      elapsedRecordField: true,
    });

    parser.parse(content, (error, data) => {
      if (error) {
        parseError.textContent = `Parse error: ${error}`;
        parseError.hidden = false;
        parseStatus.textContent = "Unable to parse FIT file.";
        statusPill.textContent = "Parse failed";
        return;
      }

      rawFit = { file_name: file.name, ...data };
      records = data.records || [];
      sessions = data.sessions || [];
      deviceInfo = data.device_infos || [];

      if (!records.length) {
        parseStatus.textContent = "No records found in this file.";
        statusPill.textContent = "No swim records";
        return;
      }

      parseStatus.textContent = `Loaded ${records.length} records.`;
      statusPill.textContent = "FIT loaded";

      const startTime = sessions[0]?.start_time
        ? new Date(sessions[0].start_time)
        : new Date(records[0].timestamp);
      editStart.value = toLocalInputValue(startTime);
      editPool.value = sessions[0]?.pool_length || "";

      const totalSeconds =
        (new Date(records[records.length - 1].timestamp) - new Date(records[0].timestamp)) / 1000;
      trimStartInput.max = totalSeconds;
      trimEndInput.max = totalSeconds;
      trimStartInput.value = 0;
      trimEndInput.value = totalSeconds;

      currentEdits.startTime = startTime;
      currentEdits.poolLength = editPool.value ? Number(editPool.value) : null;
      currentEdits.trimStart = 0;
      currentEdits.trimEnd = totalSeconds;

      const adjustedRecords = getAdjustedRecords();
      updateSummary(adjustedRecords);
      updateCharts(adjustedRecords);
      downloadButton.disabled = false;
    });
  };
  reader.readAsArrayBuffer(file);
};

uploadInput.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) {
    handleFitFile(file);
  }
});

applyEditsButton.addEventListener("click", applyEdits);

downloadButton.addEventListener("click", downloadJson);
