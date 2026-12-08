import {
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { escapeHtml, toast } from "../utils.js";

export function renderLogin(auth) {
  const app = document.querySelector("#app");
  app.innerHTML = `
    <main class="auth-layout">
      <section class="auth-card">
        <div class="brand-mark">
          <img src="./assets/icon.svg" alt="" />
          IT Activities
        </div>
        <h1>Welcome back</h1>
        <p class="muted">Sign in to manage your IT activities.</p>
        <form id="login-form" novalidate>
          <div class="form-grid" style="grid-template-columns:1fr">
            <div class="field">
              <label for="email">Email address</label>
              <input id="email" name="email" type="email" autocomplete="username" required />
            </div>
            <div class="field">
              <label for="password">Password</label>
              <div class="password-wrap">
                <input id="password" name="password" type="password" autocomplete="current-password" required />
                <button type="button" class="password-toggle" id="toggle-password" aria-label="Show password" aria-pressed="false" title="Show password">
                  <svg class="eye-visible eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M2.5 12s3.4-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.4 6.5-9.5 6.5S2.5 12 2.5 12Z"/>
                    <circle cx="12" cy="12" r="2.7"/>
                  </svg>
                  <svg class="eye-hidden eye-icon is-hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/>
                    <path d="M9.9 5.7A10.7 10.7 0 0 1 12 5.5c6.1 0 9.5 6.5 9.5 6.5a15.7 15.7 0 0 1-3.2 3.9M6.2 6.3C3.9 8 2.5 12 2.5 12s3.4 6.5 9.5 6.5c1.2 0 2.3-.2 3.3-.6"/>
                  </svg>
                </button>
              </div>
            </div>
          </div>
          <div id="login-error" class="error-box" hidden></div>
          <div class="auth-actions">
            <button class="btn btn-primary btn-full" type="submit" id="login-submit">Sign in</button>
            <button class="btn btn-ghost btn-full" type="button" id="google-login">Continue with Google</button>
          </div>
        </form>
        <p style="text-align:center;margin:16px 0 0">
          <button class="text-button" type="button" id="forgot-password">Forgot password?</button>
        </p>
      </section>
    </main>
  `;

  const form = app.querySelector("#login-form");
  const errorBox = app.querySelector("#login-error");
  const submit = app.querySelector("#login-submit");
  const google = app.querySelector("#google-login");

  app.querySelector("#toggle-password").addEventListener("click", (event) => {
    const password = app.querySelector("#password");
    const showing = password.type === "text";
    const button = event.currentTarget;
    password.type = showing ? "password" : "text";
    button.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    button.setAttribute("title", showing ? "Show password" : "Hide password");
    button.setAttribute("aria-pressed", String(!showing));
    button.querySelector(".eye-visible").classList.toggle("is-hidden", !showing);
    button.querySelector(".eye-hidden").classList.toggle("is-hidden", showing);
  });

  function showError(error) {
    const messages = {
      "auth/invalid-credential": "Email or password is incorrect.",
      "auth/user-disabled": "This account has been disabled.",
      "auth/too-many-requests": "Too many attempts. Try again later.",
      "auth/popup-blocked": "Allow popups and try Google Sign-In again.",
      "auth/popup-closed-by-user": "Google Sign-In was cancelled.",
      "auth/network-request-failed": "Network connection failed."
    };
    errorBox.textContent = messages[error.code] || error.message || "Sign-in failed.";
    errorBox.hidden = false;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    submit.disabled = true;
    submit.textContent = "Signing in...";
    try {
      await signInWithEmailAndPassword(auth,
        app.querySelector("#email").value.trim(),
        app.querySelector("#password").value
      );
    } catch (error) {
      showError(error);
    } finally {
      submit.disabled = false;
      submit.textContent = "Sign in";
    }
  });

  google.addEventListener("click", async () => {
    google.disabled = true;
    google.textContent = "Opening Google...";
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      showError(error);
    } finally {
      google.disabled = false;
      google.textContent = "Continue with Google";
    }
  });

  app.querySelector("#forgot-password").addEventListener("click", async () => {
    const email = app.querySelector("#email").value.trim();
    if (!email) {
      showError({ message: "Enter your email address first." });
      app.querySelector("#email").focus();
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      toast("Password reset email sent.");
    } catch (error) {
      showError(error);
    }
  });
}
