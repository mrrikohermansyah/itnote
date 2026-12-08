# Development Status

## Milestone 0: Project inspection and planning

- Completed.
- Workspace was empty.
- No Excel template or Firebase configuration was available.

## Milestone 1: PWA foundation

- Completed: static SPA shell, responsive layout, manifest, icons, service worker, and offline shell cache.

## Milestone 2: Firebase and authentication

- Implemented: Firebase CDN initialization, email/password login, Google login, password reset, persistent browser authentication, logout, and setup guard.
- Pending: real project configuration and authorized-domain verification.

## Milestone 3: Profile and account management

- Implemented: UID-scoped profile creation/update and logout.
- Pending: Firebase Storage profile upload and Firebase password reauthentication flow.

## Milestone 4-6: Dashboard, timer, and history

- Implemented: dashboard cards for all active timers, a live seven-day duration chart, immediate timer start, concurrent independent timers, manually entered handled-user names, timer detail capture while running, timer cancellation, manual creation, and history filters, search, edit, delete, and duplicate.
- Pending: end-to-end browser testing.
- Firestore rules permit incomplete work-code values only for active timer records; deploy the updated `firestore.rules` before using this flow.

## Milestone 7-8: Statistics and Excel

- Implemented: dashboard summary data and a seven-day activity-duration chart.
- Pending: approved Excel template and exact field mapping.

## Milestone 9-12

- PWA foundation and offline Firestore persistence are prepared.
- Deployment and acceptance testing require project credentials, hosting access, and browser verification.
