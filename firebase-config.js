// Firebase settings for the Crypto Portal (safe to be public: the database
// security rules in firestore.rules decide who can read and write trades).
// Paste the values from Firebase console → Project settings → Your apps → Web app.
window.CRYPTO_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCDKJT7BYfvTKinq8SW6z4pZwaUlRkAZG0",
  authDomain: "crypto-e6b43.firebaseapp.com",
  projectId: "crypto-e6b43",
  storageBucket: "crypto-e6b43.firebasestorage.app",
  messagingSenderId: "942160462486",
  appId: "1:942160462486:web:3638cb8ee8088b8640b8b7",
  measurementId: "G-M0Y8GKY4K4"
};
// Region the "ask" Cloud Function is deployed to (must match functions/index.js).
window.CRYPTO_FUNCTIONS_REGION = "australia-southeast1";
