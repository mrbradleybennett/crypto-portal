// Firebase settings for the Crypto Portal (safe to be public: the database
// security rules in firestore.rules decide who can read and write trades).
// Paste the values from Firebase console → Project settings → Your apps → Web app.
window.CRYPTO_FIREBASE_CONFIG = {
  apiKey: "YOUR-API-KEY",
  authDomain: "YOUR-PROJECT-ID.firebaseapp.com",
  projectId: "YOUR-PROJECT-ID",
  storageBucket: "YOUR-PROJECT-ID.firebasestorage.app",
  messagingSenderId: "",
  appId: ""
};
// Region the "ask" Cloud Function is deployed to (must match functions/index.js).
window.CRYPTO_FUNCTIONS_REGION = "australia-southeast1";
