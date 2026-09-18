// Sincronización con Firebase. La base local SIEMPRE manda: el operador
// escribe en esta terminal y la nube funciona como respaldo.
//  - Cada guardado local se sube solo (con retraso, sin estorbar).
//  - Al abrir: si la terminal está vacía y la nube tiene datos, se descargan.
//  - Si la terminal tiene datos, se conserva y se refresca el respaldo.
//  - Los archivos (fotos, PDF) van a Cloud Storage; los datos van a Firestore.
import { type AppState, type StudentDocument, stateSchema } from './domain';
import { TERMINAL } from './firebase';
const META_COLLECTION = 'cepa';
const META_DOC = 'principal';
const docPath = (d: StudentDocument) => `documentos/${d.studentId}/${d.id}`;
const extOf = (mime: string) => (mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg');
const asBlob = (data: string, mime: string) => {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};
const blobToBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(Error('No se pudo leer un archivo de la nube.'));
    r.readAsDataURL(blob);
  });
// Ninguna operación de nube puede colgar la app: sin límite de tiempo, una red
// que descarta paquetes (firewall, filtro, sin internet) deja la operación
// esperando para siempre y la interfaz se congela sin explicar nada.
const CLOUD_TIMEOUT = 20000;
const CLOUD_DOWN = 'La nube no respondió en 20 segundos. Revisa la conexión a internet de esta computadora.';
export type CloudStatus = { state: 'off' | 'idle' | 'syncing' | 'ok' | 'error'; at: string; message: string; pending: number };
const STATUS_KEY = 'cepa-cloud-status';
const INDEX_KEY = 'cepa-cloud-index';
export function readStatus(): CloudStatus {
  try { return JSON.parse(localStorage.getItem(STATUS_KEY) || '') as CloudStatus; } catch { return { state: 'idle', at: '', message: '', pending: 0 }; }
}
function writeStatus(patch: Partial<CloudStatus>) {
  const next = { ...readStatus(), ...patch, at: new Date().toISOString() };
  localStorage.setItem(STATUS_KEY, JSON.stringify(next));
  return next;
}
const readIndex = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(INDEX_KEY) || '{}'); } catch { return {}; } };
const writeIndex = (i: Record<string, string>) => localStorage.setItem(INDEX_KEY, JSON.stringify(i));
export function cloudReady() {
  // Se puede apagar desde Configuración o con cepa-cloud-enabled=0 (pruebas).
  return localStorage.getItem('cepa-cloud-enabled') !== '0';
}
export async function testCloud(): Promise<{ ok: boolean; message: string }> {
  try {
    const { getFirestore } = await import('./firebase');
    const { doc, getDoc } = await import('firebase/firestore');
    const snap = await withTimeout(getDoc(doc(await getFirestore(), META_COLLECTION, META_DOC)), CLOUD_TIMEOUT, CLOUD_DOWN);
    return { ok: true, message: snap.exists() ? 'Conectado. La nube tiene respaldo.' : 'Conectado. Aún no hay respaldo en la nube.' };
  } catch (e) {
    return { ok: false, message: `Sin conexión con la nube: ${e instanceof Error ? e.message : String(e)}` };
  }
}
// Sube el estado completo: datos a Firestore, archivos a Storage.
export async function cloudPush(state: AppState, opts: { onlyBinaries?: boolean; automatic?: boolean } = {}): Promise<CloudStatus> {
  writeStatus({ state: 'syncing', message: 'Subiendo respaldo…', pending: state.documents.length });
  try {
    const { getFirestore, getStorage } = await import('./firebase');
    const { doc, setDoc, getDoc } = await import('firebase/firestore');
    const { ref, uploadBytes, deleteObject } = await import('firebase/storage');
    const db = await getFirestore();
    const bucket = await getStorage();
    // Un envío automático nunca debe borrar el respaldo. Si esta computadora
    // tiene menos registros que la nube (equipo nuevo, datos sin cargar), se
    // omite en vez de sobrescribir. El botón «Subir ahora» sí fuerza.
    if (opts.automatic) {
      try {
        const snap = await withTimeout(getDoc(doc(db, META_COLLECTION, META_DOC)), CLOUD_TIMEOUT, CLOUD_DOWN);
        const c = (snap.data() as { counts?: { students?: number; documents?: number } } | undefined)?.counts;
        const nubeAlumnos = c?.students ?? 0;
        const nubeArchivos = c?.documents ?? 0;
        if (snap.exists() && (nubeAlumnos > state.students.length || nubeArchivos > state.documents.length)) {
          return writeStatus({ state: 'error', message: `No se envió el respaldo automático: la nube tiene ${nubeAlumnos} alumnos y ${nubeArchivos} archivos, y esta computadora ${state.students.length} y ${state.documents.length}. Si de verdad quieres reemplazarlo, abre Configuración y pulsa «Subir ahora».`, pending: state.documents.length });
        }
      } catch {
        return writeStatus({ state: 'error', message: 'No se pudo comprobar la nube antes de subir; se omite el envío automático para no borrar datos.', pending: state.documents.length });
      }
    }
    const index = readIndex();
    const next: Record<string, string> = {};
    let done = 0;
    for (const d of state.documents) {
      const path = docPath(d);
      const rev = `${d.id}:${d.data.length}`;
      next[d.id] = rev;
      if (index[d.id] === rev) { done++; continue; }
      try {
        await withTimeout(uploadBytes(ref(bucket, path), asBlob(d.data, d.mime), { contentType: d.mime }), CLOUD_TIMEOUT, CLOUD_DOWN);
        index[d.id] = rev;
        done++;
        writeStatus({ state: 'syncing', message: `Subiendo archivos… ${done}/${state.documents.length}`, pending: state.documents.length - done });
      } catch (e) { throw Error(`No se pudo subir un archivo: ${e instanceof Error ? e.message : String(e)}`); }
    }
    // Archivos borrados en local: se quitan de la nube.
    for (const id of Object.keys(index)) {
      if (!next[id]) {
        const old = state.documents.find((d) => d.id === id);
        const path = old ? docPath(old) : null;
        index[id] = '';
        if (path) { try { await deleteObject(ref(bucket, path)); } catch { /* ya no existe */ } }
      }
    }
    for (const k of Object.keys(index)) if (!next[k]) delete index[k];
    writeIndex(index);
    const payload = {
      version: state.version,
      settings: state.settings,
      students: state.students,
      requests: state.requests,
      documentIndex: state.documents.map((d) => ({ id: d.id, studentId: d.studentId, name: d.name, kind: d.kind, mime: d.mime, createdAt: d.createdAt, size: d.data.length, path: docPath(d), ext: extOf(d.mime) })),
      terminal: TERMINAL,
      updatedAt: state.updatedAt,
      savedAt: new Date().toISOString(),
      counts: { students: state.students.length, requests: state.requests.length, documents: state.documents.length },
    };
    if (JSON.stringify(payload).length > 900_000) throw Error('El respaldo de datos es muy grande para un solo documento. Avisa a soporte.');
    await withTimeout(setDoc(doc(db, META_COLLECTION, META_DOC), payload), CLOUD_TIMEOUT, CLOUD_DOWN);
    return writeStatus({ state: 'ok', message: `Respaldo al día (${payload.counts.students} alumnos, ${payload.counts.requests} solicitudes, ${payload.counts.documents} archivos).`, pending: 0 });
  } catch (e) {
    return writeStatus({ state: 'error', message: e instanceof Error ? e.message : String(e), pending: state.documents.length });
  }
}
// Descarga el estado completo desde la nube.
export async function cloudPull(): Promise<{ state: AppState; status: CloudStatus }> {
  writeStatus({ state: 'syncing', message: 'Trayendo respaldo de la nube…', pending: 0 });
  try {
    const { getFirestore, getStorage } = await import('./firebase');
    const { doc, getDoc } = await import('firebase/firestore');
    const { ref, getBlob } = await import('firebase/storage');
    const db = await getFirestore();
    const bucket = await getStorage();
    const snap = await withTimeout(getDoc(doc(db, META_COLLECTION, META_DOC)), CLOUD_TIMEOUT, CLOUD_DOWN);
    if (!snap.exists()) return { state: null as unknown as AppState, status: writeStatus({ state: 'idle', message: 'La nube no tiene respaldo todavía.', pending: 0 }) };
    const meta = snap.data() as { settings: AppState['settings']; students: AppState['students']; requests: AppState['requests']; documentIndex: { id: string; studentId: string; name: string; kind: string; mime: string; createdAt: string; path: string }[]; updatedAt: string };
    const documents: StudentDocument[] = [];
    const index: Record<string, string> = {};
    for (const item of meta.documentIndex || []) {
      try {
        const blob = await withTimeout(getBlob(ref(bucket, item.path)), 20000, 'El archivo tardó demasiado en descargar.');
        const data = await blobToBase64(blob);
        documents.push({ id: item.id, studentId: item.studentId, name: item.name, kind: item.kind, mime: item.mime as StudentDocument['mime'], data, createdAt: item.createdAt });
        index[item.id] = `${item.id}:${data.length}`;
      } catch { /* archivo ausente o sin permiso: se omite sin romper */ }
    }
    writeIndex(index);
    const state = stateSchema.parse({ version: 1, students: meta.students || [], requests: meta.requests || [], documents, settings: meta.settings, updatedAt: meta.updatedAt || new Date().toISOString() });
    return { state, status: writeStatus({ state: 'ok', message: `Respaldo descargado: ${state.students.length} alumnos, ${state.requests.length} solicitudes y ${documents.length} archivos.`, pending: 0 }) };
  } catch (e) {
    return { state: null as unknown as AppState, status: writeStatus({ state: 'error', message: e instanceof Error ? e.message : String(e), pending: 0 }) };
  }
}
const isEmpty = (s: AppState) => !s.students.length && !s.requests.length && !s.documents.length;
// Corta la espera de una operación de nube que no responde (ver CLOUD_TIMEOUT).
function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(Error(message)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
// Arranque inteligente: decide solo si bajar o subir.
export async function smartStart(local: AppState): Promise<{ action: 'offline' | 'empty' | 'pulled' | 'pushed' | 'error'; state?: AppState; message: string }> {
  if (!cloudReady()) return { action: 'offline', message: 'Respaldo en la nube apagado.' };
  try {
    const { getFirestore } = await import('./firebase');
    const { doc, getDoc } = await import('firebase/firestore');
    const snap = await withTimeout(getDoc(doc(await getFirestore(), META_COLLECTION, META_DOC)), CLOUD_TIMEOUT, CLOUD_DOWN);
    const cloudHas = snap.exists() && Boolean((snap.data() as { students?: unknown[] }).students?.length || (snap.data() as { requests?: unknown[] }).requests?.length);
    if (isEmpty(local) && cloudHas) {
      const { state, status } = await cloudPull();
      return { action: 'pulled', state, message: `Datos recuperados de la nube. ${status.message}` };
    }
    if (isEmpty(local)) return { action: 'empty', message: 'Sin datos locales ni en la nube todavía.' };
    // Automático: nunca reemplaza un respaldo con más datos. Antes forzaba y
    // bastaba abrir la app en un equipo casi vacío para borrar la nube entera.
    const status = await cloudPush(local, { automatic: true });
    return { action: status.state === 'ok' ? 'pushed' : 'error', message: status.message };
  } catch {
    return { action: 'offline', message: 'Sin internet: la app trabaja local y subirá el respaldo cuando vuelva la conexión.' };
  }
}
let timer: ReturnType<typeof setTimeout> | null = null;
// Empuja al guardar, con retraso para no saturar la red.
export function schedulePush(getState: () => AppState, delay = 2500) {
  if (!cloudReady()) return;
  if (timer) clearTimeout(timer);
  writeStatus({ pending: (readStatus().pending || 0) + 1 });
  timer = setTimeout(() => { timer = null; cloudPush(getState(), { automatic: true }).catch(() => undefined); }, delay);
}
