# IT Activities

IT Activities is a static, modular vanilla JavaScript PWA for Firebase-based IT activity tracking.

## Setup

1. Create a Firebase project.
2. Enable Email/Password and Google authentication.
3. Add the approved Web App domain(s) to Firebase Authorized Domains.
4. Create a Firestore database.
5. Copy `src/config/firebase-config.example.js` values into `src/config/firebase-config.js`.
6. Deploy `firestore.rules` using Firebase CLI.
7. Run the application from a local static server.

Example local server:

```powershell
python -m http.server 4173
```

Open `http://localhost:4173`.

## Required Setup Inputs

- Firebase Web App configuration
- Official Excel template
- GitHub repository
- Hostinger deployment credentials/domain

The application intentionally shows a Firebase setup state until configuration is supplied.
The Excel export action remains disabled until the template is installed and mapped.
