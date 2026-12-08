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

Deploy the rules from a machine with Firebase CLI access:

```powershell
firebase login
firebase use <project-id>
firebase deploy --only firestore:rules
```
