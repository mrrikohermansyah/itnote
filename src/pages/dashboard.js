import { Timestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  loadActivities,
  startTimer,
  pauseTimer,
  resumeTimer,
  stopTimer,
  cancelTimer,
  createManualActivity,
  updateActivity,
  getCustomLocations,
  addCustomLocation
} from "../data.js";
import {
  TZ,
  escapeHtml,
  formatClock,
  formatDate,
  formatDuration,
  jakartaParts,
  timestampToDate,
  isoTimeToMinutes,
  confirmDialog,
  toast
} from "../utils.js";
import { getShellContext } from "../shell.js";

let clockTimer;
let activities = [];
const OTHER_LOCATION_VALUE = "__other_location__";
const PREDEFINED_LOCATIONS = [
  "Rest Area",
  "Sec Gate Finger",
  "HSE Yard",
  "Clinic",
  "HRD",
  "Kutei Office",
  "Green Office",
  "Welding School",
  "Mess",
  "Multi Purposes Building",
  "Mosque",
  "Blue Office",
  "White Office 1st",
  "White Office 2nd",
  "White Office 3rd",
  "Control Room CCTV",
  "Red Office",
  "Warehouse",
  "Maintenance",
  "Workshop 1",
  "Workshop 2",
  "Workshop 3",
  "Workshop 4",
  "Workshop 6",
  "Workshop 7",
  "Workshop 8",
  "Workshop 9",
  "workshop 10",
  "Workshop 11",
  "Workshop 12",
  "Workshop 13",
  "Workshop 14",
  "Blasting Painting",
  "Muster Point 1",
  "Muster Point 2",
  "Muster Point 3",
  "Muster Point 4",
  "Muster Point 5",
  "Yard"
];

export async function renderDashboard(container, user) {
  if (clockTimer) clearInterval(clockTimer);
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Dashboard</h1>
        <div class="header-meta" id="dashboard-date"></div>
      </div>
      <div class="sync-status" id="sync-status">
        <span class="sync-dot"></span>
        <span id="sync-text">Synced</span>
      </div>
    </div>
    <section class="summary-grid" id="summary-grid"></section>
    <section class="panel dashboard-chart" id="activity-chart" aria-label="Activity duration over the last seven days"></section>
    <div class="action-row">
      <button class="btn btn-primary" id="start-action">
        <svg class="button-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 9 6-9 6z"/><circle cx="12" cy="12" r="9"/></svg>
        Start Activity
      </button>
      <button class="btn btn-ghost" id="create-action">
        <svg class="button-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
        Create Manual Activity
      </button>
    </div>
    <section id="activity-list"></section>
  `;

  updateHeader();
  clockTimer = setInterval(() => {
    updateHeader();
    updateDashboardMetrics();
  }, 1000);
  updateSyncStatus();
  window.addEventListener("online", updateSyncStatus);
  window.addEventListener("offline", updateSyncStatus);

  container.querySelector("#start-action").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const { profile } = getShellContext();
    const initialValues = {
      inventoryCode: "",
      userName: profile?.displayName || user.displayName || "",
      location: "",
      workCode: "",
      remarks: "",
      activityDate: jakartaParts().date
    };

    button.disabled = true;
    try {
      const activityId = await startTimer(user.uid, initialValues);
      toast("Timer started. Add the activity details.");
      const startedAt = Timestamp.now();
      const activity = {
        id: activityId,
        ...initialValues,
        startedAt,
        status: "running",
        entryType: "timer",
        accumulatedMs: 0,
        sessions: [{ startAt: startedAt, endAt: null, durationMs: 0 }]
      };
      activities = [activity, ...activities.filter((item) => item.id !== activityId)];
      renderContent(container, user);
      openActivityModal(user, activity, "timer");
      await refresh();
    } catch (error) {
      console.error(error);
      const message = error.code === "permission-denied"
        ? "Firestore denied this timer. Deploy the latest firestore.rules to this Firebase project and verify the signed-in account."
        : error.message || "Could not start the activity timer.";
      toast(message, "error");
    } finally {
      button.disabled = false;
    }
  });
  container.querySelector("#create-action").addEventListener("click", () => openActivityModal(user, null, "manual"));
  await refresh();

  async function refresh() {
    container.querySelector("#activity-list").innerHTML = `<div class="page-loading" style="min-height:220px"><div class="spinner"></div></div>`;
    try {
      activities = await loadActivities(user.uid);
      renderContent(container, user);
    } catch (error) {
      console.error(error);
      toast("Could not load activities.", "error");
    }
  }
  container.refreshDashboard = refresh;
}

function updateHeader() {
  const dateElement = document.querySelector("#dashboard-date");
  if (dateElement) {
    const now = new Date();
    dateElement.textContent = `${formatDate(now)} | ${formatClock(now)} WIB`;
  }
}

function updateRunningActivityDurations() {
  const durationElements = document.querySelectorAll(".timer-duration");
  durationElements.forEach((element) => {
    const activity = activities.find((item) => item.id === element.dataset.activityId);
    if (activity?.status === "running") {
      element.textContent = formatDuration(elapsedMs(activity));
    }
  });
}

function updateDashboardMetrics() {
  updateRunningActivityDurations();
  const today = jakartaParts().date;
  const todayDuration = activities
    .filter((activity) => activity.activityDate === today)
    .reduce((sum, activity) => sum + elapsedMs(activity), 0);
  const durationElement = document.querySelector("#duration-today");
  if (durationElement) durationElement.textContent = `${Math.round(todayDuration / 60000)} min`;

  const chart = document.querySelector("#activity-chart");
  if (!chart) return;
  const days = lastSevenDays(today);
  const dailyTotals = new Map(days.map((day) => [day.date, 0]));
  activities.forEach((activity) => {
    if (dailyTotals.has(activity.activityDate)) {
      dailyTotals.set(activity.activityDate, dailyTotals.get(activity.activityDate) + elapsedMs(activity));
    }
  });
  const maxDuration = Math.max(3600000, ...dailyTotals.values());
  dailyTotals.forEach((duration, date) => {
    const bar = chart.querySelector(`[data-chart-bar="${date}"]`);
    const label = chart.querySelector(`[data-chart-value="${date}"]`);
    if (bar) {
      bar.style.height = duration ? `${Math.max(5, (duration / maxDuration) * 100)}%` : "0%";
      bar.setAttribute("aria-label", `${date}: ${formatChartDuration(duration)}`);
      bar.title = formatChartDuration(duration);
    }
    if (label) label.textContent = formatChartDuration(duration);
  });
  const weekTotal = [...dailyTotals.values()].reduce((sum, duration) => sum + duration, 0);
  const totalElement = chart.querySelector("#chart-week-total");
  if (totalElement) totalElement.textContent = formatChartDuration(weekTotal);
}

function updateSyncStatus() {
  const status = document.querySelector("#sync-status");
  const text = document.querySelector("#sync-text");
  if (!status || !text) return;
  status.classList.toggle("offline", !navigator.onLine);
  text.textContent = navigator.onLine ? "Synced" : "Offline";
}

function renderContent(container, user) {
  const today = jakartaParts().date;
  const activeActivities = activities.filter((activity) => ["running", "paused"].includes(activity.status));
  const todayActivities = activities.filter((activity) => activity.activityDate === today);
  const totalMinutes = todayActivities.reduce((sum, activity) => sum + elapsedMs(activity) / 60000, 0);
  const summary = [
    ["Activities Today", todayActivities.length],
    ["Duration Today", `${Math.round(totalMinutes)} min`],
    ["Completed Today", todayActivities.filter((activity) => activity.status === "completed").length],
    ["Running", activeActivities.filter((activity) => activity.status === "running").length],
    ["Paused", activeActivities.filter((activity) => activity.status === "paused").length]
  ];

  document.querySelector("#summary-grid").innerHTML = summary.map(([label, value]) => `
    <article class="summary-card">
      <span>${escapeHtml(label)}</span>
      <strong ${label === "Duration Today" ? 'id="duration-today"' : ""}>${escapeHtml(value)}</strong>
    </article>
  `).join("");

  renderActivityChart(document.querySelector("#activity-chart"), today);
  const list = document.querySelector("#activity-list");
  if (!activeActivities.length) {
    list.innerHTML = `<div class="panel empty-state">No active activities right now. Start or create an activity to see it here. Completed activities are in History.</div>`;
    return;
  }

  activeActivities.sort((a, b) => {
    const aTime = timestampToDate(a.startedAt)?.getTime() || 0;
    const bTime = timestampToDate(b.startedAt)?.getTime() || 0;
    return bTime - aTime;
  });

  list.innerHTML = `<section class="activity-grid">${activeActivities.map((activity) => activityCard(activity, today)).join("")}</section>`;
  updateDashboardMetrics();

  list.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", async (event) => {
      const action = event.currentTarget.dataset.action;
      const id = event.currentTarget.dataset.id;
      const activity = activities.find((item) => item.id === id);
      try {
        if (action === "pause") await pauseTimer(user.uid, id);
        if (action === "resume") await resumeTimer(user.uid, id);
        if (action === "stop") {
          if (!isActivityDetailsComplete(activity)) {
            toast("Save the required activity details before stopping the timer.", "error");
            return;
          }
          const confirmed = await confirmDialog({
            title: "Stop activity?",
            message: "Stopping will complete this activity and save its final duration.",
            confirmLabel: "Stop Activity",
            danger: true
          });
          if (!confirmed) return;
          await stopTimer(user.uid, id);
        }
        if (action === "cancel") {
          const confirmed = await confirmDialog({
            title: "Cancel activity?",
            message: "This will stop the timer and delete this activity. This cannot be undone.",
            confirmLabel: "Cancel Activity",
            danger: true
          });
          if (!confirmed) return;
          await cancelTimer(user.uid, id);
          toast("Activity cancelled.");
          await container.refreshDashboard();
          return;
        }
        if (action === "edit") {
          openActivityModal(user, activity, activity.entryType);
          return;
        }
        if (action === "stop") toast("Activity completed.");
        if (action === "pause") toast("Activity paused.");
        if (action === "resume") toast("Activity resumed.");
        await container.refreshDashboard();
      } catch (error) {
        console.error(error);
        toast(error.message || "The operation could not be completed.", "error");
      }
    });
  });
}

function renderActivityChart(chart, today) {
  if (!chart) return;
  const days = lastSevenDays(today);
  chart.innerHTML = `
    <div class="chart-heading">
      <div>
        <h2>Activity duration</h2>
        <p>Daily tracked time · last 7 days</p>
      </div>
      <div class="chart-total"><span>Total</span><strong id="chart-week-total">00h 00m</strong></div>
    </div>
    <div class="bar-chart" role="list" aria-label="Daily activity duration">
      ${days.map((day) => `
        <div class="chart-day" role="listitem">
          <span class="chart-value" data-chart-value="${day.date}">00h 00m</span>
          <div class="chart-track">
            <div class="chart-bar" data-chart-bar="${day.date}" role="img" aria-label="${day.date}: 0h 0m"></div>
          </div>
          <span class="chart-day-label">${escapeHtml(day.label)}</span>
        </div>
      `).join("")}
    </div>
  `;
  updateDashboardMetrics();
}

function lastSevenDays(today) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    const value = date.toISOString().slice(0, 10);
    return {
      date: value,
      label: new Intl.DateTimeFormat("en", { weekday: "short", timeZone: TZ }).format(date)
    };
  });
}

function formatChartDuration(durationMs) {
  const totalMinutes = Math.round(Math.max(0, durationMs) / 60000);
  return `${Math.floor(totalMinutes / 60)}h ${String(totalMinutes % 60).padStart(2, "0")}m`;
}

function elapsedMs(activity) {
  let ms = activity.accumulatedMs || 0;
  if (activity.status === "running") {
    const open = (activity.sessions || []).find((session) => !session.endAt);
    const start = open?.startAt?.toMillis?.();
    if (typeof start === "number") ms += Math.max(0, Date.now() - start);
  }
  return ms;
}

function isActivityDetailsComplete(activity) {
  return Boolean(activity)
    && [activity.userName, activity.location, activity.workCode, activity.remarks, activity.activityDate]
      .every((value) => typeof value === "string" && value.trim());
}

function activityCard(activity, today) {
  const previous = activity.activityDate !== today;
  const started = timestampToDate(activity.startedAt);
  const ended = timestampToDate(activity.endedAt);
  const elapsed = elapsedMs(activity);
  const status = escapeHtml(activity.status);
  const detailsComplete = isActivityDetailsComplete(activity);
  const controls = activity.status === "running"
    ? `
      <button class="btn btn-ghost" data-action="pause" data-id="${activity.id}">Pause</button>
      <button class="btn btn-ghost" data-action="edit" data-id="${activity.id}">${detailsComplete ? "Edit Details" : "Add Details"}</button>
      <button class="btn btn-danger" data-action="stop" data-id="${activity.id}" ${detailsComplete ? "" : "disabled title=\"Save details before stopping\""}>Stop</button>
      <button class="btn btn-danger" data-action="cancel" data-id="${activity.id}">Cancel Activity</button>
    `
    : activity.status === "paused"
      ? `
        <button class="btn btn-primary" data-action="resume" data-id="${activity.id}">Resume</button>
        <button class="btn btn-ghost" data-action="edit" data-id="${activity.id}">${detailsComplete ? "Edit Details" : "Add Details"}</button>
        <button class="btn btn-danger" data-action="stop" data-id="${activity.id}" ${detailsComplete ? "" : "disabled title=\"Save details before stopping\""}>Stop</button>
        <button class="btn btn-danger" data-action="cancel" data-id="${activity.id}">Cancel Activity</button>
      `
      : `<button class="btn btn-ghost" data-action="edit" data-id="${activity.id}">Edit</button>`;

  return `
    <article class="panel activity-card ${previous ? "previous-day" : ""}">
      <div class="activity-card-head">
        <h3>${escapeHtml(activity.inventoryCode || "No inventory code")}</h3>
        <span class="status-badge status-${status}">${previous ? "Previous-Day · " : ""}${status}</span>
      </div>
      ${previous ? `<p class="muted">Original date: ${escapeHtml(activity.activityDate)}</p>` : ""}
      ${!detailsComplete && ["running", "paused"].includes(activity.status) ? `<p class="activity-incomplete-note">Timer is active. Add the required details to complete this record.</p>` : ""}
      <div class="activity-meta">
        <span>User: <strong>${escapeHtml(activity.userName)}</strong></span>
        <span>Location: <strong>${escapeHtml(activity.location)}</strong></span>
        <span>Work code: <strong>${escapeHtml(activity.workCode)}</strong></span>
        <span>Duration: <strong class="${activity.status === "running" ? "timer-duration" : ""}" data-activity-id="${escapeHtml(activity.id)}">${escapeHtml(formatDuration(elapsed))}</strong></span>
        <span>Start: <strong>${started ? escapeHtml(formatClock(started)) : "-"}</strong></span>
        <span>End: <strong>${ended ? escapeHtml(formatClock(ended)) : "-"}</strong></span>
      </div>
      ${activity.remarks ? `<p class="remarks">${escapeHtml(activity.remarks)}</p>` : ""}
      <div class="card-actions" style="margin-top:14px">${controls}</div>
    </article>
  `;
}

async function openActivityModal(user, activity, mode) {
  const isManual = mode === "manual";
  const { profile } = getShellContext();
  const existing = activity || {};
  const today = jakartaParts().date;
  const startTime = existing.startedAt ? localTime(timestampToDate(existing.startedAt)) : jakartaParts().time;
  const endTime = existing.endedAt ? localTime(timestampToDate(existing.endedAt)) : jakartaParts().time;
  const activeTimer = existing.entryType === "timer" && ["running", "paused"].includes(existing.status);
  const incompleteTimer = activeTimer && !isActivityDetailsComplete(existing);
  const canClose = !incompleteTimer;
  let customLocations;

  try {
    customLocations = await getCustomLocations(user.uid);
  } catch (error) {
    console.error(error);
    toast(error.message || "Could not load saved locations.", "error");
    return;
  }

  const savedLocationOptions = customLocations.filter((location) =>
    !PREDEFINED_LOCATIONS.some((predefined) => predefined.toLowerCase() === location.toLowerCase())
  );
  const defaultLocation = existing.location || profile?.settings?.defaultLocation || "";
  const selectedLocation = [...PREDEFINED_LOCATIONS, ...savedLocationOptions]
    .find((location) => location.toLowerCase() === defaultLocation.toLowerCase());
  const initialOtherLocation = Boolean(defaultLocation && !selectedLocation);

  const modal = document.createElement("div");
  modal.className = "modal-backdrop";
  modal.innerHTML = `
    <section class="modal" role="dialog" aria-modal="true" aria-labelledby="activity-modal-title">
      <div class="modal-head">
        <div class="modal-title-group">
          <h2 id="activity-modal-title">${incompleteTimer ? "Add Activity Details" : existing.id ? "Edit Activity" : isManual ? "Create Manual Activity" : "Start Activity"}</h2>
          ${activeTimer ? `
            <div class="timer-modal-status">
              <span class="status-badge status-${escapeHtml(existing.status)}">${escapeHtml(existing.status)}</span>
              <strong class="${existing.status === "running" ? "timer-duration" : ""}" data-activity-id="${escapeHtml(existing.id)}">${escapeHtml(formatDuration(elapsedMs(existing)))}</strong>
            </div>
          ` : ""}
        </div>
        ${canClose ? `<button type="button" class="btn btn-ghost" data-close>Close</button>` : ""}
      </div>
      <form id="activity-form">
        <div class="modal-body">
          <div class="form-grid">
            <div class="field">
              <label for="inventoryCode">Inventory Code</label>
              <input id="inventoryCode" name="inventoryCode" value="${escapeHtml(existing.inventoryCode || "")}" />
            </div>
            <div class="field">
              <label for="userName">User Name *</label>
              <input id="userName" name="userName" value="${escapeHtml(existing.userName || profile?.displayName || "")}" required />
            </div>
            <div class="field">
              <label for="location">Location *</label>
              <select id="location" name="location" required>
                <option value="" ${!defaultLocation ? "selected" : ""}>Select a location</option>
                ${PREDEFINED_LOCATIONS.map((location) => `
                  <option value="${escapeHtml(location)}" ${selectedLocation === location ? "selected" : ""}>${escapeHtml(location)}</option>
                `).join("")}
                ${savedLocationOptions.map((location) => `
                  <option value="${escapeHtml(location)}" ${selectedLocation === location ? "selected" : ""}>${escapeHtml(location)}</option>
                `).join("")}
                <option value="${OTHER_LOCATION_VALUE}" ${initialOtherLocation ? "selected" : ""}>Other Location</option>
              </select>
              <div id="custom-location-field" class="location-custom-field" ${initialOtherLocation ? "" : "hidden"}>
                <label for="customLocation">Enter location</label>
                <input id="customLocation" name="customLocation" value="${escapeHtml(initialOtherLocation ? defaultLocation : "")}" placeholder="Type a location" ${initialOtherLocation ? "required" : ""} />
              </div>
            </div>
            <div class="field">
              <label for="workCode">Work Code *</label>
              <select id="workCode" name="workCode" required>
                <option value="" ${!existing.workCode ? "selected" : ""} disabled>Select a work code</option>
                ${["HW", "SW", "KB", "OT", "NW", "MV", "DR"].map((code) =>
                  `<option ${existing.workCode === code ? "selected" : ""}>${code}</option>`
                ).join("")}
              </select>
            </div>
            <div class="field">
              <label for="activityDate">Activity Date *</label>
              <input id="activityDate" name="activityDate" type="date" value="${escapeHtml(existing.activityDate || today)}" required ${existing.entryType === "timer" && existing.id ? "readonly" : ""} />
            </div>
            ${isManual || existing.entryType === "manual" ? `
              <div class="field">
                <label for="startTime">Start Time *</label>
                <input id="startTime" name="startTime" type="time" value="${escapeHtml(startTime)}" required />
              </div>
              <div class="field">
                <label for="endTime">End Time *</label>
                <input id="endTime" name="endTime" type="time" value="${escapeHtml(endTime)}" required />
              </div>
            ` : ""}
            <div class="field full">
              <label for="remarks">Remarks *</label>
              <textarea id="remarks" name="remarks" required>${escapeHtml(existing.remarks || "")}</textarea>
            </div>
          </div>
          ${incompleteTimer ? `<p class="timer-form-note">The timer is already running. Add the required details and save to keep this activity.</p>` : ""}
          <div id="activity-error" class="error-box" hidden></div>
        </div>
        <div class="modal-actions">
          ${activeTimer ? `<button type="button" class="btn btn-danger" data-cancel-activity>Cancel Activity</button>` : ""}
          ${canClose ? `<button type="button" class="btn btn-ghost" data-close>Cancel</button>` : ""}
          <button type="submit" class="btn btn-primary">${incompleteTimer ? "Save Activity Details" : existing.id ? "Save Changes" : isManual ? "Save Activity" : "Start Activity"}</button>
        </div>
      </form>
    </section>
  `;
  document.body.append(modal);

  const close = () => modal.remove();
  modal.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", close));
  modal.addEventListener("click", (event) => {
    if (event.target === modal && canClose) close();
  });

  const cancelActivityButton = modal.querySelector("[data-cancel-activity]");
  if (cancelActivityButton) {
    cancelActivityButton.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const confirmed = await confirmDialog({
        title: "Cancel activity?",
        message: "This will stop the timer and delete this activity. This cannot be undone.",
        confirmLabel: "Cancel Activity",
        danger: true
      });
      if (!confirmed) return;

      button.disabled = true;
      try {
        await cancelTimer(user.uid, existing.id);
        toast("Activity cancelled.");
        close();
        await document.querySelector("#page-content").refreshDashboard?.();
      } catch (error) {
        console.error(error);
        toast(error.message || "Could not cancel this activity.", "error");
        button.disabled = false;
      }
    });
  }

  const locationSelect = modal.querySelector("#location");
  const customLocationField = modal.querySelector("#custom-location-field");
  const customLocationInput = modal.querySelector("#customLocation");
  locationSelect.addEventListener("change", () => {
    const isOther = locationSelect.value === OTHER_LOCATION_VALUE;
    customLocationField.hidden = !isOther;
    customLocationInput.required = isOther;
    if (isOther) customLocationInput.focus();
  });

  modal.querySelector("#activity-form").addEventListener("submit", async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector("[type=submit]");
    const error = form.querySelector("#activity-error");
    error.hidden = true;
    submit.disabled = true;

    const values = {
      inventoryCode: form.inventoryCode.value.trim(),
      userName: form.userName.value.trim(),
      location: form.location.value === OTHER_LOCATION_VALUE
        ? form.customLocation.value.trim()
        : form.location.value.trim(),
      workCode: form.workCode.value,
      remarks: form.remarks.value.trim(),
      activityDate: form.activityDate.value
    };

    if (!values.userName || !values.location || !values.workCode || !values.remarks || !values.activityDate) {
      error.textContent = "Complete all required fields.";
      error.hidden = false;
      submit.disabled = false;
      return;
    }

    try {
      const locationAdded = form.location.value === OTHER_LOCATION_VALUE
        && !PREDEFINED_LOCATIONS.some((location) => location.toLowerCase() === values.location.toLowerCase())
        ? await addCustomLocation(user.uid, values.location)
        : false;
      if (locationAdded) toast("Location saved for future use.");

      if (existing.id) {
        if (existing.entryType === "manual" || isManual) {
          const startMinutes = isoTimeToMinutes(form.startTime.value);
          const endMinutes = isoTimeToMinutes(form.endTime.value);
          if (startMinutes === null || endMinutes === null) throw new Error("Enter valid start and end times.");
          let durationMinutes = endMinutes - startMinutes;
          if (durationMinutes < 0) durationMinutes += 1440;
          if (durationMinutes === 0) throw new Error("Start and end times must define a positive duration.");
          const startedAt = combineDateTime(values.activityDate, form.startTime.value);
          const endedAt = combineDateTime(values.activityDate, form.endTime.value);
          if (endMinutes < startMinutes) endedAt.setDate(endedAt.getDate() + 1);
          await updateActivity(user.uid, existing.id, {
            ...values,
            startedAt: Timestamp.fromDate(startedAt),
            endedAt: Timestamp.fromDate(endedAt),
            accumulatedMs: durationMinutes * 60000,
            durationMinutes,
            sessions: [{
              startAt: Timestamp.fromDate(startedAt),
              endAt: Timestamp.fromDate(endedAt),
              durationMs: durationMinutes * 60000
            }]
          });
        } else {
          await updateActivity(user.uid, existing.id, values);
        }
        toast("Activity updated.");
      } else if (isManual) {
        const startMinutes = isoTimeToMinutes(form.startTime.value);
        const endMinutes = isoTimeToMinutes(form.endTime.value);
        if (startMinutes === null || endMinutes === null) throw new Error("Enter valid start and end times.");
        let durationMinutes = endMinutes - startMinutes;
        if (durationMinutes < 0) durationMinutes += 1440;
        if (durationMinutes === 0) throw new Error("Start and end times must define a positive duration.");
        const startedAt = combineDateTime(values.activityDate, form.startTime.value);
        const endedAt = combineDateTime(values.activityDate, form.endTime.value);
        if (endMinutes < startMinutes) endedAt.setDate(endedAt.getDate() + 1);
        await createManualActivity(user.uid, { ...values, startedAt, endedAt }, durationMinutes * 60000);
        toast("Manual activity saved.");
      } else {
        await startTimer(user.uid, values);
        toast("Activity timer started.");
      }
      close();
      await document.querySelector("#page-content").refreshDashboard?.();
    } catch (error) {
      console.error(error);
      error.hidden = false;
      error.textContent = error.message || "Could not save the activity.";
      submit.disabled = false;
    }
  });
}

function localTime(date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(date);
}

function combineDateTime(dateValue, timeValue) {
  const [year, month, day] = dateValue.split("-").map(Number);
  const [hour, minute] = timeValue.split(":").map(Number);
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour - 7, minute));
  return utcGuess;
}
