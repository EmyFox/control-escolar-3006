// Configuración de Firebase (respaldo en la nube de la Oficina 3006).
// Las credenciales viven en variables de entorno (archivo `.env`, ver
// `.env.example`) para no publicar secretos en el repositorio.
// Todo se carga de forma perezosa: la aplicación abre sin internet y sin
// pagar el costo del SDK hasta que se usa la nube.
const env = import.meta.env as Record<string, string | undefined>;
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || '',
  ...(env.VITE_FIREBASE_MEASUREMENT_ID ? { measurementId: env.VITE_FIREBASE_MEASUREMENT_ID } : {}),
};
const REQUIRED_VARS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
];
function assertConfigured() {
  const missing = REQUIRED_VARS.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(
      `Respaldo en la nube sin configurar: faltan ${missing.join(', ')}. Copia .env.example como .env y coloca las credenciales.`,
    );
  }
}
// Terminal principal: un solo equipo escribe. Nombra cada PC para distinguir.
export const TERMINAL = (() => {
  const saved = localStorage.getItem('cepa-terminal');
  return saved || 'terminal-principal';
})();
let appPromise: Promise<import('firebase/app').FirebaseApp> | null = null;
export function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      assertConfigured();
      const { initializeApp } = await import('firebase/app');
      return initializeApp(firebaseConfig);
    })();
  }
  return appPromise;
}
export async function getFirestore() {
  const { getFirestore: fs } = await import('firebase/firestore');
  return fs(await getApp());
}
export async function getStorage() {
  const { getStorage: gs } = await import('firebase/storage');
  return gs(await getApp());
}
