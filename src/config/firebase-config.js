// Replace these values with the Firebase Web App configuration from Firebase Console.
// Public Firebase configuration is not a secret.
export const firebaseConfig = {
  apiKey: "AIzaSyC-ivbm7f6fboK-lLnwUZkNBJ8JuCGrAKI",
  authDomain: "itnote-95f9f.firebaseapp.com",
  projectId: "itnote-95f9f",
  storageBucket: "itnote-95f9f.firebasestorage.app",
  messagingSenderId: "374199115985",
  appId: "1:374199115985:web:2d09d4a14355a8540ce5f0",
  measurementId: "G-EHP9WK2X2S"
};

export function firebaseIsConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
  );
}
