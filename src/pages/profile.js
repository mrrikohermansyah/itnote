import {
  updateProfile,
  ensureProfile
} from "../data.js";
import { auth } from "../firebase.js";
import { sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { escapeHtml, confirmDialog, toast } from "../utils.js";
import { refreshShellProfile } from "../shell.js";

export function renderProfile(container, user, profile) {
  container.innerHTML = `
    <div class="page-header">
      <div><h1>My Profile</h1><div class="header-meta">Manage personal information and account security.</div></div>
    </div>
    <section class="panel" style="padding:20px">
      <form id="profile-form">
        <div class="form-grid">
          <div class="field">
            <label for="displayName">Full Name</label>
            <input id="displayName" value="${escapeHtml(profile?.displayName || user.displayName || "")}" />
          </div>
          <div class="field">
            <label for="jobTitle">Job Title</label>
            <input id="jobTitle" value="${escapeHtml(profile?.jobTitle || "")}" />
          </div>
          <div class="field">
            <label for="photoURL">Profile Picture URL</label>
            <input id="photoURL" type="url" value="${escapeHtml(profile?.photoURL || user.photoURL || "")}" />
          </div>
          <div class="field">
            <label>Email Address</label>
            <input value="${escapeHtml(user.email || "")}" disabled />
          </div>
          <div class="field">
            <label>Account Provider</label>
            <input value="${escapeHtml(profile?.provider || user.providerData?.[0]?.providerId || "")}" disabled />
          </div>
          <div class="field full">
            <label>Personal Information</label>
            <p class="muted" style="margin:0">Profile records are isolated by account UID.</p>
          </div>
        </div>
        <div class="modal-actions" style="padding:16px 0 0;margin-top:16px">
          <button type="button" class="btn btn-ghost" id="password-reset">Send Password Reset Email</button>
          <button type="submit" class="btn btn-primary">Save Profile</button>
        </div>
      </form>
    </section>
    <section class="panel profile-account-actions" aria-labelledby="account-actions-title">
      <div>
        <h2 id="account-actions-title">Account actions</h2>
        <p class="muted">Sign out securely from this device.</p>
      </div>
      <button type="button" class="btn btn-danger profile-logout-button" id="profile-logout">
        <svg class="button-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10 17l5-5-5-5M15 12H3"/>
          <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>
        </svg>
        Log out
      </button>
    </section>
  `;

  container.querySelector("#profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.currentTarget.querySelector("[type=submit]");
    submit.disabled = true;
    try {
      await updateProfile(user.uid, {
        displayName: container.querySelector("#displayName").value.trim(),
        jobTitle: container.querySelector("#jobTitle").value.trim(),
        photoURL: container.querySelector("#photoURL").value.trim()
      });
      const updated = await ensureProfile(user);
      refreshShellProfile(updated);
      toast("Profile saved.");
    } catch (error) {
      console.error(error);
      toast(error.message || "Could not save profile.", "error");
    } finally {
      submit.disabled = false;
    }
  });

  container.querySelector("#password-reset").addEventListener("click", async () => {
    if (!user.email) {
      toast("No email address is associated with this account.", "error");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, user.email);
      toast("Password reset email sent.");
    } catch (error) {
      toast(error.message || "Could not send reset email.", "error");
    }
  });

  container.querySelector("#profile-logout").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const confirmed = await confirmDialog({
      title: "Log out?",
      message: "You will be signed out of IT Activities on this device.",
      confirmLabel: "Log out",
      danger: true
    });
    if (!confirmed) return;

    button.disabled = true;
    try {
      await signOut(auth);
    } catch (error) {
      console.error(error);
      toast(error.message || "Could not log out.", "error");
      button.disabled = false;
    }
  });
}
