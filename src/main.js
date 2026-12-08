import { auth, db, isConfigured } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { renderLogin } from "./pages/login.js";
import { renderShell } from "./shell.js";
import { toast } from "./utils.js";

window.addEventListener("offline", () => toast("You are offline. Pending changes will synchronize.", "error"));
window.addEventListener("online", () => toast("Connection restored.", "success"));

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").then((registration) => {
      if (registration.waiting) {
        toast("A new application version is available. Refresh to update.");
      }
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            toast("A new application version is available. Refresh to update.");
          }
        });
      });
    }).catch((error) => console.warn("Service worker registration failed:", error));
  });
}

function renderConfigurationError() {
  document.querySelector("#app").innerHTML = `
    <main class="auth-layout">
      <section class="auth-card">
        <div class="brand-mark">
          <img src="./assets/icon.svg" alt="" />
          IT Activities
        </div>
        <h1>Firebase configuration required</h1>
        <p class="muted">Add the Firebase Web App configuration to <strong>src/config/firebase-config.js</strong>, then reload this page.</p>
        <p class="muted">A configuration example is available in <strong>src/config/firebase-config.example.js</strong>.</p>
      </section>
    </main>
  `;
}

if (!isConfigured) {
  renderConfigurationError();
} else {
  onAuthStateChanged(auth, (user) => {
    if (user) {
      renderShell(user);
    } else {
      renderLogin(auth);
    }
  });
}
