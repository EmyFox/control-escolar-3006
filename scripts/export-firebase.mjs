// Exporta o importa datos entre un respaldo JSON de CEPA y Firebase.
//
//   node scripts/export-firebase.mjs subir  respaldo.json   # local -> nube
//   node scripts/export-firebase.mjs bajar  respaldo.json   # nube  -> local
//   node scripts/export-firebase.mjs estado                  # ver qué hay en la nube
//
// Requiere un solo requisito: que las reglas de Firestore y Storage permitan
// lectura/escritura a esta terminal (ver REGLAS-FIREBASE.md).
import { readFile, writeFile } from 'node:fs/promises';
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
// Credenciales desde variables de entorno (archivo `.env`, ver `.env.example`).
// Ejecuta con: node --env-file=.env scripts/export-firebase.mjs estado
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
const db = getFirestore(app);
const bucket = getStorage(app);
const META = ['cepa', 'principal'];
const docPath = (d) => `documentos/${d.studentId}/${d.id}`;
const extOf = (mime) => (mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg');
const toBlob = (data, mime) => {
  const bin = Buffer.from(data, 'base64');
  return new Blob([bin], { type: mime });
};
const toBase64 = async (blob) => Buffer.from(await blob.arrayBuffer()).toString('base64');
// En Node no existe getBlob(); se descarga con la URL firmada del archivo.
const bajarArchivo = async (path) => {
  const url = await getDownloadURL(ref(bucket, path));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo descargar ${path} (${res.status})`);
  return Buffer.from(await res.arrayBuffer()).toString('base64');
};
async function subir(file) {
  const state = JSON.parse(await readFile(file, 'utf8'));
  let subidos = 0;
  for (const d of state.documents || []) {
    await uploadBytes(ref(bucket, docPath(d)), toBlob(d.data, d.mime), { contentType: d.mime });
    subidos++;
    if (subidos % 25 === 0) console.log(`  … ${subidos}/${state.documents.length} archivos`);
  }
  await setDoc(doc(db, ...META), {
    version: 1,
    settings: state.settings,
    students: state.students || [],
    requests: state.requests || [],
    documentIndex: (state.documents || []).map((d) => ({ id: d.id, studentId: d.studentId, name: d.name, kind: d.kind, mime: d.mime, createdAt: d.createdAt, size: d.data.length, path: docPath(d), ext: extOf(d.mime) })),
    terminal: 'script-export',
    updatedAt: state.updatedAt || new Date().toISOString(),
    savedAt: new Date().toISOString(),
    counts: { students: (state.students || []).length, requests: (state.requests || []).length, documents: (state.documents || []).length },
  });
  console.log(`Listo. ${subidos} archivos y ${(state.students || []).length} alumnos en la nube.`);
}
async function bajar(file) {
  const snap = await getDoc(doc(db, ...META));
  if (!snap.exists()) throw new Error('La nube no tiene respaldo todavía.');
  const meta = snap.data();
  const documents = [];
  for (const item of meta.documentIndex || []) {
    try {
      documents.push({ id: item.id, studentId: item.studentId, name: item.name, kind: item.kind, mime: item.mime, data: await bajarArchivo(item.path), createdAt: item.createdAt });
    } catch (e) { console.warn(`Aviso: no se pudo bajar ${item.path}: ${e.message}`); }
  }
  const state = { version: 1, students: meta.students || [], requests: meta.requests || [], documents, settings: meta.settings, updatedAt: meta.updatedAt };
  await writeFile(file, JSON.stringify(state, null, 2));
  console.log(`Guardado ${file}: ${state.students.length} alumnos, ${state.requests.length} solicitudes, ${documents.length} archivos.`);
}
async function estado() {
  const snap = await getDoc(doc(db, ...META));
  if (!snap.exists()) return console.log('La nube no tiene respaldo todavía.');
  const m = snap.data();
  console.log(`Terminal: ${m.terminal}`);
  console.log(`Guardado: ${m.savedAt}`);
  console.log(`Contenido: ${m.counts?.students ?? '?'} alumnos, ${m.counts?.requests ?? '?'} solicitudes, ${m.counts?.documents ?? '?'} archivos.`);
}
const [cmd, file] = process.argv.slice(2);
try {
  if (cmd === 'subir') await subir(file || 'respaldo.json');
  else if (cmd === 'bajar') await bajar(file || 'respaldo-nube.json');
  else if (cmd === 'estado') await estado();
  else console.log('Uso: node scripts/export-firebase.mjs subir|bajar|estado [archivo.json]');
  process.exit(0);
} catch (e) {
  console.error('Error:', e.message);
  process.exit(1);
}
