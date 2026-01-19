const admin = require('firebase-admin');
const path = require('path');

let db;

// Initialize Firebase Admin SDK
const initializeFirebase = () => {
  try {
    // Prevent re-initialization
    if (admin.apps.length > 0) {
      return admin.firestore();
    }

    // 1️⃣ Production / CI / Cloud (using env variables)
    if (
      process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_PRIVATE_KEY &&
      process.env.FIREBASE_CLIENT_EMAIL
    ) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        }),
      });
    }
    // 2️⃣ Local development (service account JSON)
    else {
      const serviceAccount = require(
        path.join(__dirname, '..', 'serviceAccountKey.json')
      );

      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    }

    console.log('✅ Firebase Admin initialized successfully');
    return admin.firestore();
  } catch (error) {
    console.error('❌ Firebase initialization error:', error);
    throw error;
  }
};

// Initialize once
db = initializeFirebase();

module.exports = { admin, db };
