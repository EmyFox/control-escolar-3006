import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';

// Credenciales desde variables de entorno (archivo `.env`, ver `.env.example`).
// Ejecuta con: node --env-file=.env scripts/verify-cloud.mjs
const REQUIRED = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
];
const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Faltan variables de entorno: ${missing.join(', ')}. Copia .env.example como .env o ejecuta con node --env-file=.env.`);
  process.exit(1);
}
const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID,
};
const app = initializeApp(firebaseConfig);
const snap = await getDoc(doc(getFirestore(app), 'cepa', 'principal'));
if (!snap.exists()) throw new Error('El documento cepa/principal no existe en la nube.');
const d = snap.data();
console.log(`Nube: ${d.counts.students} alumnos, ${d.counts.requests} solicitudes, terminal=${d.terminal}, savedAt=${d.savedAt}`);
const examenes = d.requests.reduce((n, r) => n + r.entries.reduce((m, e) => m + e.subjects.length, 0), 0);
console.log(`Examenes en nube: ${examenes}. Etapas: ${[...new Set(d.requests.map(r => r.stage))].sort().join(',')}`);
process.exit(0);
