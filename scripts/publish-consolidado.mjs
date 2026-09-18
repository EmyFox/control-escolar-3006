import fs from 'node:fs';
import path from 'node:path';
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc } from 'firebase/firestore';

// Credenciales desde variables de entorno (archivo `.env`, ver `.env.example`).
// Ejecuta con: node --env-file=.env scripts/publish-consolidado.mjs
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

const root = process.cwd();
const statePath = path.join(root, 'CEPA-respaldo-consolidado-excels.json');
if (!fs.existsSync(statePath)) throw new Error('No existe CEPA-respaldo-consolidado-excels.json. Genera el consolidado primero.');
const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));

const payload = {
  version: state.version,
  settings: state.settings,
  students: state.students,
  requests: state.requests,
  documentIndex: [],
  terminal: 'consolidado-excels',
  updatedAt: state.updatedAt,
  savedAt: new Date().toISOString(),
  counts: { students: state.students.length, requests: state.requests.length, documents: 0 },
};
const bytes = Buffer.byteLength(JSON.stringify(payload));
console.log(`Subiendo respaldo: ${payload.counts.students} alumnos, ${payload.counts.requests} solicitudes (${(bytes / 1024).toFixed(0)} KB)`);
if (bytes > 900_000) throw new Error('El respaldo supera 900 KB y no cabe en un documento de Firestore.');
const app = initializeApp(firebaseConfig);
await setDoc(doc(getFirestore(app), 'cepa', 'principal'), payload);
console.log('Respaldo consolidado publicado en Firestore (cepa/principal).');
process.exit(0);
