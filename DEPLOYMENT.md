# Deployment Guide

## GitHub Pages

1. Push the repository to GitHub.
2. Enable GitHub Pages for the `main` branch or a GitHub Actions workflow.
3. Verify `manifest.json` and `service-worker.js` resolve under the repository base path.
4. Add the GitHub Pages domain to Firebase Authorized Domains.
5. Confirm HTTPS and PWA installation.

## Hostinger

1. Upload the static application files to the Hostinger web root.
2. Enable HTTPS.
3. Add the production domain to Firebase Authorized Domains.
4. Configure the production Firebase Web App values in `src/config/firebase-config.js` before deployment.
5. Do not upload Firebase service-account keys or private credentials.

## Firebase Rules

Publishing the website (for example, to GitHub Pages) does **not** publish Firestore rules. The app currently uses Firebase project `itnote-95f9f`; verify that this matches `projectId` in `src/config/firebase-config.js` before deploying.

From the project root on a machine with Firebase CLI access:

```powershell
firebase login
firebase deploy --only firestore:rules --project itnote-95f9f
```

Wait for Firebase CLI to confirm that the rules were released, then reload the app. If you do not use the CLI, open the matching project in Firebase Console, go to **Firestore Database → Rules**, replace the rules with the contents of `firestore.rules`, and click **Publish**.

The immediate-start timer requires rules that allow an owner to create an incomplete `running` timer (its work code starts empty). Each activity tracks its own running/paused state, so multiple timers can run independently without a shared active-state document.
