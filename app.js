const STORAGE_KEY = "runstreak.entries.v1";

const state = {
  entries: loadEntries(),
  viewDate: startOfMonth(new Date()),
  selectedDate: null
};

const els = {
  streakDay: document.querySelector("#streakDay"),
  currentStreak: document.querySelector("#currentStreak"),
  totalKm: document.querySelector("#totalKm"),
  streakKm: document.querySelector("#streakKm"),
  todayStatus: document.querySelector("#todayStatus"),
  todayMark: document.querySelector("#todayMark"),
  kmInput: document.querySelector("#kmInput"),
  runForm: document.querySelector("#runForm"),
  calendarGrid: document.querySelector("#calendarGrid"),
  monthTitle: document.querySelector("#monthTitle"),
  prevMonth: document.querySelector("#prevMonth"),
  nextMonth: document.querySelector("#nextMonth"),
  todayButton: document.querySelector("#todayButton"),
  editDialog: document.querySelector("#editDialog"),
  editForm: document.querySelector("#editForm"),
  editDateLabel: document.querySelector("#editDateLabel"),
  editTitle: document.querySelector("#editTitle"),
  editKmInput: document.querySelector("#editKmInput"),
  deleteRun: document.querySelector("#deleteRun")
};

render();

els.runForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const km = parseKm(els.kmInput.value);
  if (!km) {
    els.kmInput.focus();
    return;
  }
  saveRun(dateKey(new Date()), km);
  els.kmInput.value = "";
  render();
});

document.querySelectorAll("[data-km]").forEach((button) => {
  button.addEventListener("click", () => {
    els.kmInput.value = button.dataset.km;
    els.runForm.requestSubmit();
  });
});

// Export till HYBRID 84: alla löprundor som en JSON-fil (delas via iOS-menyn om det går).
document.querySelector("#exportRuns").addEventListener("click", async () => {
  const json = JSON.stringify({ app: "runstreak", exportedAt: new Date().toISOString(), entries: state.entries }, null, 1);
  const name = `runstreak-${dateKey(new Date())}.json`;
  const file = new File([json], name, { type: "application/json" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Runstreak" }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

els.prevMonth.addEventListener("click", () => {
  state.viewDate = addMonths(state.viewDate, -1);
  renderCalendar();
});

els.nextMonth.addEventListener("click", () => {
  state.viewDate = addMonths(state.viewDate, 1);
  renderCalendar();
});

els.todayButton.addEventListener("click", () => {
  state.viewDate = startOfMonth(new Date());
  renderCalendar();
});

els.calendarGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-date]");
  if (!button) return;
  openEditor(button.dataset.date);
});

els.editForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const km = parseKm(els.editKmInput.value);
  if (!km) {
    els.editKmInput.focus();
    return;
  }
  saveRun(state.selectedDate, km);
  closeEditor();
  render();
});

els.deleteRun.addEventListener("click", () => {
  if (!state.selectedDate) return;
  delete state.entries[state.selectedDate];
  persist();
  closeEditor();
  render();
});

function render() {
  renderStats();
  renderQuickLog();
  renderCalendar();
}

function renderStats() {
  const today = dateKey(new Date());
  const streak = getCurrentStreak(today);
  const totalKm = Object.values(state.entries).reduce((sum, entry) => sum + entry.km, 0);

  els.streakDay.textContent = streak.days;
  els.currentStreak.textContent = streak.days;
  els.totalKm.textContent = formatKm(totalKm);
  els.streakKm.textContent = formatKm(streak.km);
}

function renderQuickLog() {
  const today = dateKey(new Date());
  const entry = state.entries[today];

  els.todayStatus.textContent = entry ? `${formatKm(entry.km)} km loggat` : "Inte loggad än";
  els.todayMark.classList.toggle("is-logged", Boolean(entry));
  els.kmInput.placeholder = entry ? formatKm(entry.km) : "5.0";
}

function renderCalendar() {
  els.monthTitle.textContent = new Intl.DateTimeFormat("sv-SE", {
    month: "long",
    year: "numeric"
  }).format(state.viewDate);

  els.calendarGrid.replaceChildren();

  const year = state.viewDate.getFullYear();
  const month = state.viewDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let i = 0; i < startOffset; i += 1) {
    const empty = document.createElement("div");
    empty.className = "day-cell is-empty";
    els.calendarGrid.append(empty);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const current = new Date(year, month, day);
    const key = dateKey(current);
    const entry = state.entries[key];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day-cell";
    button.dataset.date = key;
    button.dataset.level = entry ? kmLevel(entry.km) : "0";
    button.setAttribute("aria-label", entry ? `${day}, ${formatKm(entry.km)} km` : `${day}, ej loggad`);

    if (key === dateKey(new Date())) {
      button.classList.add("is-today");
    }

    const dateNumber = document.createElement("span");
    dateNumber.textContent = day;
    button.append(dateNumber);

    if (entry) {
      const km = document.createElement("small");
      km.textContent = formatKm(entry.km);
      button.append(km);
    }

    els.calendarGrid.append(button);
  }
}

function openEditor(key) {
  const date = fromDateKey(key);
  const entry = state.entries[key];
  state.selectedDate = key;

  els.editDateLabel.textContent = new Intl.DateTimeFormat("sv-SE", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(date);
  els.editTitle.textContent = entry ? "Ändra pass" : "Logga pass";
  els.editKmInput.value = entry ? formatKm(entry.km) : "";
  els.deleteRun.hidden = !entry;
  els.editDialog.showModal();
  els.editKmInput.focus();
}

function closeEditor() {
  state.selectedDate = null;
  els.editDialog.close();
}

function saveRun(key, km) {
  state.entries[key] = {
    km,
    loggedAt: new Date().toISOString()
  };
  persist();
}

function getCurrentStreak(todayKey) {
  let cursor = fromDateKey(todayKey);
  const todayEntry = state.entries[todayKey];

  if (!todayEntry) {
    cursor = addDays(cursor, -1);
  }

  let days = 0;
  let km = 0;

  while (true) {
    const key = dateKey(cursor);
    const entry = state.entries[key];
    if (!entry) break;
    days += 1;
    km += entry.km;
    cursor = addDays(cursor, -1);
  }

  return { days, km };
}

function kmLevel(km) {
  if (km >= 10) return "4";
  if (km >= 5) return "3";
  if (km >= 3) return "2";
  return "1";
}

function parseKm(value) {
  const normalized = String(value).replace(",", ".");
  const number = Number.parseFloat(normalized);
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.round(number * 10) / 10;
}

function formatKm(value) {
  return Number(value).toLocaleString("sv-SE", {
    maximumFractionDigits: 1
  });
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fromDateKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(date, months) {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([key, entry]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && entry && Number.isFinite(entry.km))
        .map(([key, entry]) => [key, { km: entry.km, loggedAt: entry.loggedAt || null }])
    );
  } catch {
    return {};
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
}
