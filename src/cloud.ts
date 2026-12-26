// Sincronización con Firebase. La base local SIEMPRE manda, pero ahora la nube
// se FUSIONA con ella: nunca se reemplaza una copia por otra.
//  - Al abrir: se une lo local con lo de la nube, se guarda el resultado y se sube.
//  - Un CURP, teléfono, correo o matrícula vacíos jamás pisan uno capturado.
//  - Un equipo viejo con menos registros ya no puede borrar el respaldo.
//  - Si la nube cambia mientras la app está abierta, se incorpora sola.
//  - Si falla la red, se reintenta solo; el operador nunca decide nada.
import { type AppState, type StudentDocument, stateSchema } from './domain';
import { emptyMergeStats, mergeStates, pruneState, type MergeStats } from './merge';
import { native } from './storage';
import { TERMINAL } from './firebase';
import packageInfo from '../package.json';
export const APP_VERSION = packageInfo.version;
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
const CLOUD_DOWN = 'La nube no respondió en 20 segundos. Se reintentará solo.';
const RETRY_MS = 120000;
export type CloudStatus = { state: 'off' | 'idle' | 'syncing' | 'ok' | 'error'; at: string; okAt?: string; message: string; pending: number };
export type CloudIndexItem = { id: string; studentId: string; name: string; kind: string; mime: string; createdAt: string; path: string; size?: number; ext?: string };
export type CloudMeta = {
  students?: AppState['students'];
  requests?: AppState['requests'];
  deleted?: AppState['deleted'];
  settings?: AppState['settings'];
  updatedAt?: string;
  trash?: AppState['trash'];
  conflicts?: AppState['conflicts'];
  documentIndex?: CloudIndexItem[];
  counts?: { students?: number; requests?: number; documents?: number; withCurp?: number; withPhone?: number; withEmail?: number };
};
export type PushResult = { status: CloudStatus; state: AppState; stats: MergeStats };
export type PullResult = { status: CloudStatus; state: AppState | null; stats: MergeStats };
const STATUS_KEY = 'cepa-cloud-status';
const INDEX_KEY = 'cepa-cloud-index';
const listeners = new Set<(status: CloudStatus) => void>();
export function readStatus(): CloudStatus {
  try { return JSON.parse(localStorage.getItem(STATUS_KEY) || '') as CloudStatus; } catch { return { state: 'idle', at: '', message: '', pending: 0 }; }
}
function writeStatus(patch: Partial<CloudStatus>) {
  const next = { ...readStatus(), ...patch, at: new Date().toISOString() };
  localStorage.setItem(STATUS_KEY, JSON.stringify(next));
  // Cualquier cambio de estado se refleja en pantalla: así un respaldo atrasado
  // deja de pasar inadvertido.
  for (const listener of listeners) { try { listener(next); } catch { /* un oyente roto no detiene la sincronización */ } }
  return next;
}
/** La interfaz se suscribe para mostrar el estado del respaldo sin pulsar nada. */
export function subscribeStatus(listener: (status: CloudStatus) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const readIndex = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(INDEX_KEY) || '{}'); } catch { return {}; } };
const writeIndex = (i: Record<string, string>) => localStorage.setItem(INDEX_KEY, JSON.stringify(i));
export function cloudReady() {
  // La versión web trabaja siempre contra la nube: no hay copia local.
  if (!native) return true;
  // Se puede apagar desde Configuración o con cepa-cloud-enabled=0 (pruebas).
  return localStorage.getItem('cepa-cloud-enabled') !== '0';
}
export async function testCloud(): Promise<{ ok: boolean; message: string }> {
  try {
    const { getFirestore } = await import('./firebase');
    const { doc, getDocFromServer } = await import('firebase/firestore');
    const snap = await withTimeout(getDocFromServer(doc(await getFirestore(), META_COLLECTION, META_DOC)), CLOUD_TIMEOUT, CLOUD_DOWN);
    return { ok: true, message: snap.exists() ? 'Conectado. La nube tiene respaldo.' : 'Conectado. Aún no hay respaldo en la nube.' };
  } catch (e) {
    return { ok: false, message: `Sin conexión con la nube: ${e instanceof Error ? e.message : String(e)}` };
  }
}
const personal = (state: AppState) => ({
  withCurp: state.students.filter((s) => (s.curp || '').trim()).length,
  withPhone: state.students.filter((s) => (s.phone || '').trim()).length,
  withEmail: state.students.filter((s) => (s.email || '').trim()).length,
});
/** Convierte lo que hay en el documento de la nube en un estado válido. */
export function stateFromMeta(meta: CloudMeta, documents: StudentDocument[]): AppState {
  return stateSchema.parse(pruneState({
    version: 1,
    students: meta.students || [],
    requests: meta.requests || [],
    documents,
    deleted: meta.deleted || { students: [], requests: [], documents: [] },
    trash: meta.trash,
    conflicts: meta.conflicts,
    settings: meta.settings,
    updatedAt: meta.updatedAt || new Date().toISOString(),
  } as AppState));
}
// Sube el estado completo ya fusionado: datos a Firestore, archivos a Storage.
// La escritura es una TRANSACCIÓN: si otra computadora guardó entre la lectura y
// la escritura, Firestore repite la operación con los datos frescos. Nunca se
// pierde un cambio ajeno ni se escribe una copia con menos información.
export async function cloudPush(state: AppState, opts: { onlyBinaries?: boolean; automatic?: boolean } = {}): Promise<PushResult> {
  writeStatus({ state: 'syncing', message: 'Revisando el respaldo…', pending: state.documents.length });
  try {
    const { getFirestore, getStorage } = await import('./firebase');
    const { doc, runTransaction } = await import('firebase/firestore');
    const { ref, uploadBytes, deleteObject } = await import('firebase/storage');
    const db = await getFirestore();
    const bucket = await getStorage();
    const index = readIndex();
    // 1) Los archivos primero: son inmutables (mismo identificador, mismo
    //    contenido), así la transacción final es breve y sin ventanas de riesgo.
    let done = 0;
    for (const d of state.documents) {
      const rev = `${d.id}:${d.data.length}`;
      if (index[d.id] === rev) { done++; continue; }
      try {
        await withTimeout(uploadBytes(ref(bucket, docPath(d)), asBlob(d.data, d.mime), { contentType: d.mime }), CLOUD_TIMEOUT, CLOUD_DOWN);
        index[d.id] = rev;
        done++;
        writeStatus({ state: 'syncing', message: `Subiendo archivos… ${done}/${state.documents.length}`, pending: state.documents.length - done });
      } catch (e) { throw Error(`No se pudo subir un archivo: ${e instanceof Error ? e.message : String(e)}`); }
    }
    // 2) Leer + fusionar + escribir sin ventana de carrera.
    const metaRef = doc(db, META_COLLECTION, META_DOC);
    const result = await withTimeout(runTransaction(db, async (tx) => {
      const snap = await tx.get(metaRef);
      const meta = snap.exists() ? (snap.data() as CloudMeta) : null;
      const merged = mergeStates(state, meta ? stateFromMeta(meta, []) : null);
      const next = merged.state;
      const documentIndex = buildDocumentIndex(next, meta?.documentIndex || []);
      const payload = {
        version: next.version,
        settings: next.settings,
        students: next.students,
        requests: next.requests,
        deleted: next.deleted,
        trash: next.trash,
        conflicts: next.conflicts,
        documentIndex,
        terminal: TERMINAL,
        appVersion: APP_VERSION,
        updatedAt: next.updatedAt,
        savedAt: new Date().toISOString(),
        counts: { students: next.students.length, requests: next.requests.length, documents: documentIndex.length, ...personal(next) },
      };
      if (JSON.stringify(payload).length > 900_000) throw Error('El respaldo de datos es muy grande para un solo documento. Avisa a soporte.');
      tx.set(metaRef, payload);
      const paths: Record<string, string> = {};
      for (const item of meta?.documentIndex || []) paths[item.id] = item.path;
      return { next, stats: merged.stats, documentIndex, paths, counts: payload.counts };
    }), CLOUD_TIMEOUT, CLOUD_DOWN);
    // 3) Limpieza: solo se borra un archivo cuando la papelera caducó de verdad.
    const kept = new Set(result.documentIndex.map((item) => item.id));
    for (const id of Object.keys(index)) {
      if (kept.has(id)) continue;
      const path = result.paths[id] || null;
      delete index[id];
      if (path) { try { await deleteObject(ref(bucket, path)); } catch { /* ya no existe */ } }
    }
    writeIndex(index);
    return {
      status: writeStatus({ state: 'ok', okAt: new Date().toISOString(), message: `Respaldo al día (${result.counts.students} alumnos, ${result.counts.withCurp} con CURP, ${result.counts.withPhone} con teléfono).`, pending: 0 }),
      state: result.next,
      stats: result.stats,
    };
  } catch (e) {
    return { status: writeStatus({ state: 'error', message: e instanceof Error ? e.message : String(e), pending: state.documents.length }), state, stats: emptyMergeStats() };
  }
}
// Índice final del respaldo: archivos de esta computadora + los que solo están
// en la nube + los de la papelera (su archivo se conserva hasta que caduque).
function buildDocumentIndex(state: AppState, cloudIndex: CloudIndexItem[]): CloudIndexItem[] {
  const byId = new Map<string, CloudIndexItem>();
  for (const d of state.documents) byId.set(d.id, { id: d.id, studentId: d.studentId, name: d.name, kind: d.kind, mime: d.mime, createdAt: d.createdAt, size: d.data.length, path: docPath(d), ext: extOf(d.mime) });
  for (const item of cloudIndex) if (!byId.has(item.id) && !state.deleted.documents.includes(item.id)) byId.set(item.id, item);
  for (const item of state.trash.documents) if (!byId.has(item.data.id)) byId.set(item.data.id, { id: item.data.id, studentId: item.data.studentId, name: item.data.name, kind: item.data.kind, mime: item.data.mime, createdAt: item.data.createdAt, size: 0, path: item.data.path, ext: extOf(item.data.mime) });
  return [...byId.values()];
}
/** Baja un archivo de la papelera para restaurar un expediente completo. */
export async function downloadDocument(path: string): Promise<string> {
  const { getStorage } = await import('./firebase');
  const { ref, getBlob } = await import('firebase/storage');
  const blob = await withTimeout(getBlob(ref(await getStorage(), path)), 20000, 'El archivo tardó demasiado en descargar.');
  return blobToBase64(blob);
}
// Descarga el respaldo y lo FUSIONA con lo que hay en esta computadora.
export async function cloudPull(local: AppState): Promise<PullResult> {
  writeStatus({ state: 'syncing', message: 'Trayendo respaldo de la nube…', pending: 0 });
  try {
    const { getFirestore, getStorage } = await import('./firebase');
    const { doc, getDocFromServer } = await import('firebase/firestore');
    const { ref, getBlob } = await import('firebase/storage');
    const db = await getFirestore();
    const bucket = await getStorage();
    const snap = await withTimeout(getDocFromServer(doc(db, META_COLLECTION, META_DOC)), CLOUD_TIMEOUT, CLOUD_DOWN);
    if (!snap.exists()) return { state: null, stats: emptyMergeStats(), status: writeStatus({ state: 'idle', message: 'La nube no tiene respaldo todavía.', pending: 0 }) };
    const meta = snap.data() as CloudMeta;
    const documents: StudentDocument[] = [];
    const index: Record<string, string> = {};
    const trashed = new Set((meta.trash?.documents || []).map((item) => item.data.id));
    for (const item of meta.documentIndex || []) {
      if (trashed.has(item.id)) continue;
      try {
        const blob = await withTimeout(getBlob(ref(bucket, item.path)), 20000, 'El archivo tardó demasiado en descargar.');
        const data = await blobToBase64(blob);
        documents.push({ id: item.id, studentId: item.studentId, name: item.name, kind: item.kind, mime: item.mime as StudentDocument['mime'], data, createdAt: item.createdAt });
        index[item.id] = `${item.id}:${data.length}`;
      } catch { /* archivo ausente o sin permiso: se omite sin romper */ }
    }
    writeIndex(index);
    const merged = mergeStates(local, stateFromMeta(meta, documents));
    const { state } = merged;
    return {
      state,
      stats: merged.stats,
      status: writeStatus({ state: 'ok', okAt: new Date().toISOString(), message: `Respaldo revisado: ${state.students.length} alumnos, ${state.requests.length} solicitudes y ${state.documents.length} archivos.`, pending: 0 }),
    };
  } catch (e) {
    return { state: null, stats: emptyMergeStats(), status: writeStatus({ state: 'error', message: e instanceof Error ? e.message : String(e), pending: 0 }) };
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
// Arranque inteligente: siempre deja las dos copias iguales y con todo.
export async function smartStart(local: AppState): Promise<{ action: 'offline' | 'empty' | 'pulled' | 'pushed' | 'error'; state?: AppState; stats?: MergeStats; message: string }> {
  if (!cloudReady()) return { action: 'offline', message: 'Respaldo en la nube apagado.' };
  try {
    const { getFirestore } = await import('./firebase');
    const { doc, getDocFromServer } = await import('firebase/firestore');
    const snap = await withTimeout(getDocFromServer(doc(await getFirestore(), META_COLLECTION, META_DOC)), CLOUD_TIMEOUT, CLOUD_DOWN);
    const meta = snap.exists() ? (snap.data() as CloudMeta) : null;
    const cloudHas = Boolean(meta?.students?.length);
    // Si aquí faltan archivos que la nube sí tiene (por ejemplo, una descarga
    // interrumpida), se traen antes de subir nada: nunca se borra un expediente.
    const missingDocuments = (meta?.documentIndex || []).some((item) => !local.documents.some((d) => d.id === item.id) && !local.deleted.documents.includes(item.id));
    if ((isEmpty(local) && cloudHas) || missingDocuments) {
      const result = await cloudPull(local);
      if (!result.state) return { action: 'error', message: result.status.message };
      return { action: 'pulled', state: result.state, stats: result.stats, message: result.status.message };
    }
    if (isEmpty(local) && !cloudHas) return { action: 'empty', message: 'Sin datos locales ni en la nube todavía.' };
    // Antes aquí se comparaban conteos y el envío automático quedaba bloqueado
    // para siempre si la nube tenía "más" alumnos. Ahora se fusiona: nunca se
    // borra nada y el respaldo no se queda congelado.
    const result = await cloudPush(local, { automatic: true });
    if (result.status.state !== 'ok') return { action: 'error', message: result.status.message, state: result.state, stats: result.stats };
    return { action: 'pushed', state: result.state, stats: result.stats, message: result.status.message };
  } catch {
    return { action: 'offline', message: native ? 'Sin internet: la app trabaja local y el respaldo se pondrá al día solo.' : 'Sin conexión a internet. La versión web guarda todo en la nube, así que necesita conexión para abrir y guardar.' };
  }
}
let timer: ReturnType<typeof setTimeout> | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
// Reintento silencioso: si la nube falla, se vuelve a intentar sin molestar.
function pushLater(getState: () => AppState, onMerged?: (state: AppState) => void) {
  if (retry) return;
  retry = setTimeout(() => {
    retry = null;
    cloudPush(getState(), { automatic: true })
      .then((r) => {
        if (r.status.state !== 'ok') { pushLater(getState, onMerged); return; }
        if (onMerged && JSON.stringify(r.state) !== JSON.stringify(getState())) onMerged(r.state);
      })
      .catch(() => pushLater(getState, onMerged));
  }, RETRY_MS);
}
// Empuja al guardar, con retraso para no saturar la red. `onMerged` recibe el
// estado definitivo de la nube para que esta computadora quede idéntica.
export function schedulePush(getState: () => AppState, onMerged?: (state: AppState) => void, delay = 2500) {
  if (!cloudReady()) return;
  if (timer) clearTimeout(timer);
  writeStatus({ pending: (readStatus().pending || 0) + 1 });
  timer = setTimeout(() => {
    timer = null;
    cloudPush(getState(), { automatic: true })
      .then((r) => {
        if (r.status.state !== 'ok') { pushLater(getState, onMerged); return; }
        if (onMerged && JSON.stringify(r.state) !== JSON.stringify(getState())) onMerged(r.state);
      })
      .catch(() => pushLater(getState, onMerged));
  }, delay);
}
// Escucha la nube mientras la app está abierta: si otra computadora publica
// datos más completos, se incorporan solos en segundos, sin tocar nada.
export function watchCloud(getLocal: () => AppState, onMerged: (state: AppState, stats: MergeStats) => void) {
  if (!cloudReady()) return () => undefined;
  let stop: (() => void) | undefined;
  let cancelled = false;
  (async () => {
    try {
      const { getFirestore } = await import('./firebase');
      const { doc, onSnapshot } = await import('firebase/firestore');
      const unsubscribe = onSnapshot(doc(await getFirestore(), META_COLLECTION, META_DOC), (snap) => {
        if (cancelled || !snap.exists() || snap.metadata.hasPendingWrites) return;
        try {
          const merged = mergeStates(getLocal(), stateFromMeta(snap.data() as CloudMeta, []));
          const useful = merged.stats.addedStudents + merged.stats.addedRequests + merged.stats.recoveredFields + merged.stats.addedDocuments;
          if (useful > 0 && merged.changed) onMerged(merged.state, merged.stats);
        } catch { /* documento incompleto o de otra versión: se ignora */ }
      }, () => { /* sin conexión: se reintenta al guardar */ });
      if (cancelled) unsubscribe(); else stop = unsubscribe;
    } catch { /* nube sin configurar */ }
  })();
  return () => { cancelled = true; stop?.(); };
}
