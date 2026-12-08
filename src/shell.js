import { signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { auth } from "./firebase.js";
import { ensureProfile } from "./data.js";
import { escapeHtml, confirmAction } from "./utils.js";
import { renderDashboard } from "./pages/dashboard.js";
import { renderHistory } from "./pages/history.js";
import { renderProfile } from "./pages/profile.js";

let currentUser;
let currentProfile;

export async function renderShell(user) {
  currentUser = user;
  const app = document.querySelector("#app");
  app.innerHTML = `<main class="page-loading"><div class="spinner"></div><p>Loading your workspace...</p></main>`;
  try {
    currentProfile = await ensureProfile(user);
  } catch (error) {
    console.error(error);
  }
  renderFrame();
  route();
  window.removeEventListener("hashchange", route);
  window.addEventListener("hashchange", route);
}

function renderFrame() {
  const name = currentProfile?.displayName || currentUser.displayName || currentUser.email || "User";
  const initial = escapeHtml(name.trim().charAt(0).toUpperCase());
  const photo = currentProfile?.photoURL || currentUser.photoURL;
  const avatar = photo
    ? `<img class="avatar" src="${escapeHtml(photo)}" alt="" />`
    : `<div class="avatar">${initial}</div>`;

  document.querySelector("#app").innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand-mark">
          <img src="./assets/icon.svg" alt="" />
          IT Activities
        </div>
        <nav class="nav-list" aria-label="Primary navigation">
          <a class="nav-link" data-route="dashboard" href="#/dashboard">${navIcon("dashboard")}<span>Dashboard</span></a>
          <a class="nav-link" data-route="history" href="#/history">${navIcon("history")}<span>Activity History</span></a>
          <a class="nav-link" data-route="profile" href="#/profile">${navIcon("profile")}<span>My Profile</span></a>
        </nav>
        <div class="sidebar-user">
          ${avatar}
          <div>
            <strong>${escapeHtml(name)}</strong>
            <button type="button" class="text-button" id="sidebar-logout">Logout</button>
          </div>
        </div>
      </aside>
      <main class="main" id="page-content"></main>
      <nav class="mobile-nav" aria-label="Mobile navigation">
        <a class="nav-link" data-route="dashboard" href="#/dashboard">${navIcon("dashboard")}<span>Dashboard</span></a>
        <a class="nav-link" data-route="history" href="#/history">${navIcon("history")}<span>History</span></a>
        <a class="nav-link" data-route="profile" href="#/profile">${navIcon("profile")}<span>Profile</span></a>
      </nav>
    </div>
  `;

  document.querySelector("#sidebar-logout").addEventListener("click", async () => {
    if (!confirmAction("Log out of IT Activities?")) return;
    await signOut(auth);
  });
}

function navIcon(name) {
  const paths = {
    dashboard: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
    profile: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.7-3.3 3.2-5 7-5s6.3 1.7 7 5"/>'
  };
  return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

export function getShellContext() {
  return { user: currentUser, profile: currentProfile };
}

export function refreshShellProfile(profile) {
  currentProfile = profile;
  renderFrame();
  route();
  window.removeEventListener("hashchange", route);
  window.addEventListener("hashchange", route);
}

function route() {
  const path = location.hash.replace(/^#\/?/, "") || "dashboard";
  document.querySelectorAll(".nav-link[data-route]").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === path);
  });

  if (path === "history") {
    renderHistory(document.querySelector("#page-content"), currentUser);
  } else if (path === "profile") {
    renderProfile(document.querySelector("#page-content"), currentUser, currentProfile);
  } else {
    renderDashboard(document.querySelector("#page-content"), currentUser);
  }
}
