import {
  loadActivities,
  deleteActivity,
  createManualActivity,
  updateActivity
} from "../data.js";
import { Timestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  escapeHtml,
  confirmDialog,
  toast,
  formatDuration,
  timestampToDate,
  jakartaParts,
  isoTimeToMinutes,
  TZ
} from "../utils.js";

let historyTimer;

export async function renderHistory(container, user) {
  if (historyTimer) clearInterval(historyTimer);
  container.innerHTML = `
    <div class="page-header">
      <div><h1>Activity History</h1><div class="header-meta">Search, filter, and manage your activities.</div></div>
      <button class="btn btn-ghost" id="export-excel">Export Excel</button>
    </div>
    <section class="panel" style="padding:16px">
      <div class="history-toolbar">
        <div class="search-field">
          <input id="history-search" type="search" placeholder="Search inventory, handled user, location, remarks" />
        </div>
      </div>
      <div class="filter-row" style="margin-top:12px">
        <div class="field">
          <label for="date-filter">Date range</label>
          <select id="date-filter">
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="month">This month</option>
            <option value="previous-month">Previous month</option>
            <option value="custom">Custom range</option>
          </select>
        </div>
        <div class="field">
          <label for="work-filter">Work code</label>
          <select id="work-filter">
            <option value="">All</option>
            ${["HW","SW","KB","OT","NW","MV","DR"].map((code) => `<option>${code}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="status-filter">Status</label>
          <select id="status-filter">
            <option value="">All</option>
            <option value="running">Running</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
          </select>
        </div>
        <div class="field" id="custom-start-field" hidden>
          <label for="custom-start">Start date</label>
          <input id="custom-start" type="date" />
        </div>
        <div class="field" id="custom-end-field" hidden>
          <label for="custom-end">End date</label>
          <input id="custom-end" type="date" />
        </div>
      </div>
      <div id="history-content" style="margin-top:16px"></div>
    </section>
  `;

  let activities = [];
  try {
    container.querySelector("#history-content").innerHTML = `<div class="page-loading" style="min-height:220px"><div class="spinner"></div></div>`;
    activities = await loadActivities(user.uid);
  } catch (error) {
    console.error(error);
    container.querySelector("#history-content").innerHTML = `<div class="empty-state">Could not load activity history.</div>`;
  }

  const controls = container.querySelectorAll("#history-search,#date-filter,#work-filter,#status-filter,#custom-start,#custom-end");
  controls.forEach((control) => control.addEventListener("input", renderRows));
  container.querySelector("#date-filter").addEventListener("change", (event) => {
    const custom = event.target.value === "custom";
    container.querySelector("#custom-start-field").hidden = !custom;
    container.querySelector("#custom-end-field").hidden = !custom;
  });

  container.querySelector("#export-excel").addEventListener("click", () => {
    toast("Excel export will be enabled after the official template is added.", "error");
  });

  renderRows();
  historyTimer = setInterval(() => {
    if (!container.querySelector("#history-content")) {
      clearInterval(historyTimer);
      historyTimer = null;
      return;
    }
    updateLiveDurations(container, activities);
  }, 1000);

  function renderRows() {
    const search = container.querySelector("#history-search").value.trim().toLowerCase();
    const dateFilter = container.querySelector("#date-filter").value;
    const workFilter = container.querySelector("#work-filter").value;
    const statusFilter = container.querySelector("#status-filter").value;
    const today = jakartaParts().date;

    let rows = activities.filter((activity) => {
      const text = [activity.inventoryCode, activity.userName, activity.location, activity.remarks]
        .join(" ").toLowerCase();
      if (search && !text.includes(search)) return false;
      if (workFilter && activity.workCode !== workFilter) return false;
      if (statusFilter && activity.status !== statusFilter) return false;

      if (dateFilter === "today") return activity.activityDate === today;
      if (dateFilter === "yesterday") return activity.activityDate === shiftDate(today, -1);
      if (dateFilter === "7") return activity.activityDate >= shiftDate(today, -6);
      if (dateFilter === "30") return activity.activityDate >= shiftDate(today, -29);
      if (dateFilter === "month") return activity.activityDate.startsWith(today.slice(0, 7));
      if (dateFilter === "previous-month") return activity.activityDate.startsWith(previousMonth(today));
      if (dateFilter === "custom") {
        const start = container.querySelector("#custom-start").value;
        const end = container.querySelector("#custom-end").value;
        if (start && activity.activityDate < start) return false;
        if (end && activity.activityDate > end) return false;
      }
      return true;
    });

    rows.sort((a, b) => {
      if (a.activityDate !== b.activityDate) return b.activityDate.localeCompare(a.activityDate);
      const aTime = timestampToDate(a.startedAt)?.getTime() || 0;
      const bTime = timestampToDate(b.startedAt)?.getTime() || 0;
      return bTime - aTime;
    });

    const content = container.querySelector("#history-content");
    if (!rows.length) {
      content.innerHTML = `<div class="empty-state">No activities match the selected filters.</div>`;
      return;
    }

    content.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Inventory</th><th>Handled User</th><th>Location</th><th>Code</th><th>Duration</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${rows.map((activity) => `
              <tr>
                <td>${escapeHtml(activity.activityDate)}</td>
                <td>${escapeHtml(activity.inventoryCode || "-")}</td>
                <td>${escapeHtml(activity.userName || "-")}</td>
                <td>${escapeHtml(activity.location)}</td>
                <td>${escapeHtml(activity.workCode)}</td>
                <td><span class="${activity.status === "running" ? "history-timer-duration" : ""}" data-activity-id="${escapeHtml(activity.id)}">${escapeHtml(formatDuration(activityDurationMs(activity)))}</span></td>
                <td><span class="status-badge status-${escapeHtml(activity.status)}">${escapeHtml(activity.status)}</span></td>
                <td>
                  <button class="text-button" data-edit="${escapeHtml(activity.id)}">Edit</button>
                  <button class="text-button" data-delete="${escapeHtml(activity.id)}">Delete</button>
                  ${activity.entryType === "manual" ? `<button class="text-button" data-duplicate="${escapeHtml(activity.id)}">Duplicate</button>` : ""}
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      <div class="mobile-cards">
        ${rows.map((activity) => `
          <article class="panel activity-card">
            <div class="activity-card-head">
              <h3>${escapeHtml(activity.inventoryCode || "No inventory code")}</h3>
              <span class="status-badge status-${escapeHtml(activity.status)}">${escapeHtml(activity.status)}</span>
            </div>
            <div class="activity-meta">
              <span>Date: <strong>${escapeHtml(activity.activityDate)}</strong></span>
              <span>Handled user: <strong>${escapeHtml(activity.userName || "-")}</strong></span>
              <span>Location: <strong>${escapeHtml(activity.location)}</strong></span>
              <span>Duration: <strong class="${activity.status === "running" ? "history-timer-duration" : ""}" data-activity-id="${escapeHtml(activity.id)}">${escapeHtml(formatDuration(activityDurationMs(activity)))}</strong></span>
            </div>
            <div class="card-actions">
              <button class="btn btn-ghost" data-edit="${escapeHtml(activity.id)}">Edit</button>
              <button class="btn btn-danger" data-delete="${escapeHtml(activity.id)}">Delete</button>
              ${activity.entryType === "manual" ? `<button class="btn btn-ghost" data-duplicate="${escapeHtml(activity.id)}">Duplicate</button>` : ""}
            </div>
          </article>
        `).join("")}
      </div>
    `;

    content.querySelectorAll("[data-edit]").forEach((button) => {
      button.addEventListener("click", async () => {
        const activity = activities.find((item) => item.id === button.dataset.edit);
        if (!activity) return;
        await openHistoryEditor(user, activity, async () => {
          activities = await loadActivities(user.uid);
          renderRows();
        });
      });
    });

    content.querySelectorAll("[data-delete]").forEach((button) => {
      button.addEventListener("click", async () => {
        const confirmed = await confirmDialog({
          title: "Delete activity?",
          message: "This activity will be permanently deleted. This cannot be undone.",
          confirmLabel: "Delete Activity",
          danger: true
        });
        if (!confirmed) return;
        try {
          await deleteActivity(user.uid, button.dataset.delete);
          toast("Activity deleted.");
          activities = await loadActivities(user.uid);
          renderRows();
        } catch (error) {
          toast(error.message || "Could not delete activity.", "error");
        }
      });
    });

    content.querySelectorAll("[data-duplicate]").forEach((button) => {
      button.addEventListener("click", async () => {
        const activity = activities.find((item) => item.id === button.dataset.duplicate);
        if (!activity) return;
        try {
          await createManualActivity(user.uid, {
            inventoryCode: activity.inventoryCode,
            userName: activity.userName,
            location: activity.location,
            workCode: activity.workCode,
            remarks: activity.remarks,
            activityDate: activity.activityDate,
            startedAt: timestampToDate(activity.startedAt),
            endedAt: timestampToDate(activity.endedAt)
          }, activity.accumulatedMs || 0);
          toast("Activity duplicated.");
          activities = await loadActivities(user.uid);
          renderRows();
        } catch (error) {
          toast(error.message || "Could not duplicate activity.", "error");
        }
      });
    });
  }
}

async function openHistoryEditor(user, activity, onSaved) {
  const isManual = activity.entryType === "manual";
  const startedAt = timestampToDate(activity.startedAt);
  const endedAt = timestampToDate(activity.endedAt);
  const modal = document.createElement("div");
  modal.className = "modal-backdrop";
  modal.innerHTML = `
    <section class="modal" role="dialog" aria-modal="true" aria-labelledby="history-edit-title">
      <div class="modal-head">
        <h2 id="history-edit-title">Edit Activity</h2>
        <button type="button" class="btn btn-ghost" data-close aria-label="Close">×</button>
      </div>
      <form id="history-edit-form">
        <div class="modal-body">
          <div class="form-grid">
            <div class="field">
              <label for="edit-inventoryCode">Inventory Code</label>
              <input id="edit-inventoryCode" name="inventoryCode" value="${escapeHtml(activity.inventoryCode || "")}" />
            </div>
            <div class="field">
              <label for="edit-userName">Handled User Name *</label>
              <input id="edit-userName" name="userName" value="${escapeHtml(activity.userName || "")}" placeholder="Name of the person you assisted" required />
            </div>
            <div class="field">
              <label for="edit-location">Location *</label>
              <input id="edit-location" name="location" value="${escapeHtml(activity.location || "")}" required />
            </div>
            <div class="field">
              <label for="edit-workCode">Work Code *</label>
              <select id="edit-workCode" name="workCode" required>
                <option value="" disabled ${!activity.workCode ? "selected" : ""}>Select a work code</option>
                ${["HW", "SW", "KB", "OT", "NW", "MV", "DR"].map((code) =>
                  `<option value="${code}" ${activity.workCode === code ? "selected" : ""}>${code}</option>`
                ).join("")}
              </select>
            </div>
            <div class="field">
              <label for="edit-activityDate">Activity Date *</label>
              <input id="edit-activityDate" name="activityDate" type="date" value="${escapeHtml(activity.activityDate || "")}" required ${isManual ? "" : "readonly"} />
            </div>
            ${isManual ? `
              <div class="field">
                <label for="edit-startTime">Start Time *</label>
                <input id="edit-startTime" name="startTime" type="time" value="${escapeHtml(startedAt ? formatLocalTime(startedAt) : "")}" required />
              </div>
              <div class="field">
                <label for="edit-endTime">End Time *</label>
                <input id="edit-endTime" name="endTime" type="time" value="${escapeHtml(endedAt ? formatLocalTime(endedAt) : "")}" required />
              </div>
            ` : ""}
            <div class="field full">
              <label for="edit-remarks">Remarks *</label>
              <textarea id="edit-remarks" name="remarks" required>${escapeHtml(activity.remarks || "")}</textarea>
            </div>
          </div>
          ${isManual ? "" : `<p class="muted">Timer dates and durations are kept as recorded to preserve timer accuracy.</p>`}
          <div id="history-edit-error" class="error-box" hidden></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    </section>
  `;
  document.body.append(modal);
  const close = () => modal.remove();
  modal.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", close));
  modal.addEventListener("click", (event) => {
    if (event.target === modal) close();
  });

  modal.querySelector("#history-edit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector("[type=submit]");
    const error = modal.querySelector("#history-edit-error");
    submit.disabled = true;
    error.hidden = true;
    try {
      const values = {
        inventoryCode: form.inventoryCode.value.trim(),
        userName: form.userName.value.trim(),
        location: form.location.value.trim(),
        workCode: form.workCode.value,
        remarks: form.remarks.value.trim(),
        activityDate: form.activityDate.value
      };
      if (!values.userName || !values.location || !values.workCode || !values.remarks || !values.activityDate) {
        throw new Error("Complete all required fields.");
      }

      if (isManual) {
        const startMinutes = isoTimeToMinutes(form.startTime.value);
        const endMinutes = isoTimeToMinutes(form.endTime.value);
        if (startMinutes === null || endMinutes === null) throw new Error("Enter valid start and end times.");
        let durationMinutes = endMinutes - startMinutes;
        if (durationMinutes < 0) durationMinutes += 1440;
        if (durationMinutes === 0) throw new Error("Start and end times must define a positive duration.");
        const updatedStart = combineDateTime(values.activityDate, form.startTime.value);
        const updatedEnd = combineDateTime(values.activityDate, form.endTime.value);
        if (endMinutes < startMinutes) updatedEnd.setDate(updatedEnd.getDate() + 1);
        const durationMs = durationMinutes * 60000;
        const startTimestamp = Timestamp.fromDate(updatedStart);
        const endTimestamp = Timestamp.fromDate(updatedEnd);
        await updateActivity(user.uid, activity.id, {
          ...values,
          startedAt: startTimestamp,
          endedAt: endTimestamp,
          accumulatedMs: durationMs,
          durationMinutes,
          sessions: [{ startAt: startTimestamp, endAt: endTimestamp, durationMs }]
        });
      } else {
        await updateActivity(user.uid, activity.id, values);
      }
      close();
      toast("Activity updated.");
      try {
        await onSaved();
      } catch (refreshError) {
        console.error(refreshError);
        toast("Activity was saved, but history could not be refreshed.", "error");
      }
    } catch (saveError) {
      console.error(saveError);
      error.textContent = saveError.message || "Could not update this activity.";
      error.hidden = false;
      submit.disabled = false;
    }
  });
}

function formatLocalTime(date) {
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
  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute));
}

function updateLiveDurations(container, activities) {
  container.querySelectorAll(".history-timer-duration").forEach((element) => {
    const activity = activities.find((item) => item.id === element.dataset.activityId);
    if (activity?.status === "running") {
      element.textContent = formatDuration(activityDurationMs(activity));
    }
  });
}

function activityDurationMs(activity) {
  let durationMs = activity.accumulatedMs || 0;
  if (activity.status === "running") {
    const openSession = (activity.sessions || []).find((session) => !session.endAt);
    const startedAt = timestampToDate(openSession?.startAt)?.getTime();
    if (startedAt) durationMs += Math.max(0, Date.now() - startedAt);
  }
  return durationMs;
}

function shiftDate(dateText, days) {
  const date = new Date(`${dateText}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function previousMonth(dateText) {
  const [year, month] = dateText.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return date.toISOString().slice(0, 7);
}
