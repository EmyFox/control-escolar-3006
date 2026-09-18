import { check, type Update } from '@tauri-apps/plugin-updater';
import { getVersion } from '@tauri-apps/api/app';
import { native } from './storage';

// Actualización automática firmada. La app consulta `latest.json` en Firebase
// Hosting, descarga el instalador y lo aplica. El usuario nunca baja nada a mano.
// Solo funciona en la aplicación de escritorio instalada, no en la vista previa.

export type UpdatePhase = 'idle' | 'checking' | 'downloading' | 'installing' | 'current' | 'error';
export type UpdateStatus = { phase: UpdatePhase; current: string; available: string; percent: number; message: string };
export type UpdateProgress = { phase: 'downloading' | 'installing'; percent: number };

export const initialUpdateStatus: UpdateStatus = { phase: 'idle', current: '', available: '', percent: 0, message: '' };

const AUTO_KEY = 'cepa-actualizacion-automatica';

/** La actualización al abrir viene activada; puede desactivarse desde Configuración. */
export function autoUpdateEnabled() { return localStorage.getItem(AUTO_KEY) !== '0'; }
export function setAutoUpdateEnabled(on: boolean) { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); }

export async function currentAppVersion(): Promise<string> {
  if (!native) return '';
  try { return await getVersion(); } catch { return ''; }
}

/** Devuelve la actualización disponible o `null` si ya está al día. */
export async function checkForUpdate(): Promise<Update | null> {
  if (!native) return null;
  return check({ timeout: 30000 });
}

/** Descarga e instala. En Windows la aplicación se cierra sola al terminar de descargar. */
export async function installUpdate(update: Update, onProgress: (progress: UpdateProgress) => void): Promise<void> {
  let contentLength = 0;
  let downloaded = 0;
  await update.downloadAndInstall(event => {
    if (event.event === 'Started') {
      contentLength = event.data.contentLength ?? 0;
    } else if (event.event === 'Progress') {
      downloaded += event.data.chunkLength;
      const percent = contentLength ? Math.min(100, Math.round((downloaded / contentLength) * 100)) : 0;
      onProgress({ phase: 'downloading', percent });
    } else {
      onProgress({ phase: 'installing', percent: 100 });
    }
  }, { timeout: 300000 });
}

/**
 * Busca e instala sin intervención. Pensado para el arranque: si algo falla
 * (sin internet, servidor caído) se ignora en silencio y la app sigue normal.
 */
export async function runAutomaticUpdate(onChange: (status: UpdateStatus) => void, cancelled: () => boolean): Promise<void> {
  const version = await currentAppVersion();
  if (cancelled()) return;
  onChange({ phase: 'checking', current: version, available: '', percent: 0, message: 'Buscando actualizaciones…' });
  let update: Update | null = null;
  try { update = await checkForUpdate(); } catch { onChange({ ...initialUpdateStatus, current: version }); return; }
  if (cancelled()) return;
  if (!update) { onChange({ phase: 'current', current: version, available: '', percent: 0, message: `Tienes la última versión (${version}).` }); return; }
  onChange({ phase: 'downloading', current: version, available: update.version, percent: 0, message: `Actualizando a la versión ${update.version}…` });
  await installUpdate(update, ({ phase, percent }) => {
    if (cancelled()) return;
    onChange({ phase, current: version, available: update!.version, percent, message: phase === 'installing' ? 'Instalando la actualización. La aplicación se reiniciará sola.' : `Descargando la versión ${update!.version}… ${percent}%` });
  });
}

/** Búsqueda manual desde Configuración: informa el resultado y los errores. */
export async function runManualUpdate(onChange: (status: UpdateStatus) => void): Promise<void> {
  const version = await currentAppVersion();
  onChange({ phase: 'checking', current: version, available: '', percent: 0, message: 'Buscando actualizaciones…' });
  const update = await checkForUpdate();
  if (!update) { onChange({ phase: 'current', current: version, available: '', percent: 0, message: `Ya tienes la última versión (${version}).` }); return; }
  onChange({ phase: 'downloading', current: version, available: update.version, percent: 0, message: `Descargando la versión ${update.version}…` });
  await installUpdate(update, ({ phase, percent }) => onChange({ phase, current: version, available: update.version, percent, message: phase === 'installing' ? 'Instalando la actualización. La aplicación se reiniciará sola.' : `Descargando la versión ${update.version}… ${percent}%` }));
}
