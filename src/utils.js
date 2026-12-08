export const TZ = "Asia/Jakarta";

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function jakartaParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
    dateTime: `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`
  };
}

export function formatDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

export function formatClock(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(date);
}

export function formatDuration(ms) {
  const safeMs = Math.max(0, Number(ms) || 0);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

export function durationMinutes(ms) {
  return Math.round((Math.max(0, Number(ms) || 0) / 60000) * 100) / 100;
}

export function timestampToDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  return new Date(value);
}

export function isoTimeToMinutes(time) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time));
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function toast(message, type = "success") {
  const region = document.querySelector("#toast-region");
  if (!region) return;
  const element = document.createElement("div");
  element.className = `toast ${type}`;
  element.textContent = message;
  region.append(element);
  setTimeout(() => element.remove(), 4000);
}

export function confirmAction(message) {
  return window.confirm(message);
}

export function confirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false
}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <section class="modal confirmation-dialog" role="alertdialog" aria-modal="true"
        aria-labelledby="confirmation-title" aria-describedby="confirmation-message">
        <div class="modal-head">
          <h2 id="confirmation-title">${escapeHtml(title)}</h2>
          <button type="button" class="btn btn-ghost" data-cancel aria-label="Close">×</button>
        </div>
        <div class="modal-body">
          <p id="confirmation-message">${escapeHtml(message)}</p>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-cancel>${escapeHtml(cancelLabel)}</button>
          <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-confirm>${escapeHtml(confirmLabel)}</button>
        </div>
      </section>
    `;
    document.body.append(backdrop);

    const cancelButtons = backdrop.querySelectorAll("[data-cancel]");
    const confirmButton = backdrop.querySelector("[data-confirm]");
    let settled = false;

    function finish(confirmed) {
      if (settled) return;
      settled = true;
      document.removeEventListener("keydown", handleKeydown);
      backdrop.remove();
      resolve(confirmed);
    }

    function handleKeydown(event) {
      if (event.key === "Escape") finish(false);
    }

    cancelButtons.forEach((button) => button.addEventListener("click", () => finish(false)));
    confirmButton.addEventListener("click", () => finish(true));
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) finish(false);
    });
    document.addEventListener("keydown", handleKeydown);
    cancelButtons[cancelButtons.length - 1].focus();
  });
}
