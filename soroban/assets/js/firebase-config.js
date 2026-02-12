// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// TODO: Replace the following with your app's Firebase project configuration
// You can get this from the Firebase Console -> Project Settings -> General -> Your Apps
const firebaseConfig = {
  apiKey: "AIzaSyAYx0e-7TP98Tr7yNoYhrfcqb_qSZDR4Kg",
  authDomain: "geniuswebcomp.firebaseapp.com",
  databaseURL: "https://geniuswebcomp-default-rtdb.firebaseio.com",
  projectId: "geniuswebcomp",
  storageBucket: "geniuswebcomp.firebasestorage.app",
  messagingSenderId: "369534330465",
  appId: "1:369534330465:web:8a6fbb9b281655dac56c20"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const rtdb = getDatabase(app);

export { auth, db, rtdb };
