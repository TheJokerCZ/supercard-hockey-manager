import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  projectId: 'hockey-superstars',
  appId: '1:457365205251:web:5dda090cfcd872a9227936',
  storageBucket: 'hockey-superstars.firebasestorage.app',
  apiKey: 'AIzaSyDA-7WN_EKaUMeDzn7MvkQ9tLkluV_7Jsk',
  authDomain: 'hockey-superstars.firebaseapp.com',
  messagingSenderId: '457365205251',
  measurementId: 'G-7WZ3J1S7SF',
};

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
auth.languageCode = 'cs';
export const db = getFirestore(firebaseApp);
