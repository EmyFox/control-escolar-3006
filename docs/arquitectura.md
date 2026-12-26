# Arquitectura

Oficina 3006 · Control Escolar es una **aplicación de escritorio** para Windows
construida con **Tauri 2 + React 19 + TypeScript + SQLite**. La base de datos
vive en la computadora de la oficina; **Firebase es solo respaldo** y la nube se
fusiona con los datos locales, nunca los reemplaza.

## Vista de pájaro

```text
┌──────────────────────────── Aplicación de escritorio (Tauri) ───────────────────────────┐
│                                                                                         │
│  React 19 + TypeScript (src/)                                                           │
│  ┌──────────────┐  ┌───────────────┐  ┌────────────────┐  ┌──────────────────────────┐  │
│  │ App.tsx      │  │ RequestEditor │  │ Dossier.tsx    │  │ Settings · QuickScan     │  │
│  │ vistas       │  │ captura       │  │ expediente     │  │ configuración · escáner  │  │
│  └──────┬───────┘  └──────┬────────┘  └───────┬────────┘  └────────────┬─────────────┘  │
│         │                 │                   │                        │                │
│  ┌──────▼─────────────────▼───────────────────▼────────────────────────▼─────────────┐  │
│  │ domain.ts (esquemas Zod, reglas)   ·   merge.ts (fusión)   ·   exports.ts         │  │
│  │ importer.ts (Excel) · face.ts (rostro) · updater.ts (actualizaciones)             │  │
│  └──────┬───────────────────────┬───────────────────────┬────────────────────────────┘  │
│         │ storage.ts            │ cloud.ts              │ invokes Tauri                 │
│  ┌──────▼──────────────┐  ┌─────▼─────────────────┐  ┌──▼─────────────────────────────┐ │
│  │ SQLite local        │  │ Firebase (respaldo)   │  │ Rust (src-tauri/src/lib.rs)    │ │
│  │ %APPDATA%\mx.cepa.  │  │ Firestore cepa/       │  │ SQLite WAL · escáner WIA vía   │ │
│  │ control-escolar\    │  │ principal · Storage   │  │ PowerShell · plugin updater    │ │
│  │ cepa.sqlite         │  │ documentos/{id}/{doc} │  │                                │ │
│  └─────────────────────┘  └───────────────────────┘  └────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────────────┘

Vista web (solo desarrollo / despliegue opcional en Netlify): mismo frontend, sin Tauri.
Guarda en IndexedDB solo en desarrollo; la versión publicada trabaja siempre contra la nube
y exige sesión (Firebase Auth).
```

## Capas y responsabilidades

| Capa | Archivos | Responsabilidad |
|---|---|---|
| Interfaz | `src/App.tsx`, `RequestEditor.tsx`, `StudentForm.tsx`, `Dossier.tsx`, `Settings.tsx`, `QuickScan.tsx`, `FaceIdentify.tsx`, `Login.tsx`, `Root.tsx`, `components.tsx`, `styles.css`, `ui-polish.css` | Vistas, accesibilidad, navegación y captura. `Root.tsx` decide entre la app de escritorio (abre directo) y la vista web (pide sesión). |
| Dominio | `src/domain.ts` | Esquemas Zod, catálogos (22 módulos, tipos de documento, fotos), búsqueda de alumnos, validaciones de exportación, tarifa, etapas, CURP, rostro. |
| Persistencia local | `src/storage.ts` | Guarda/carga el estado: SQLite vía Tauri (`invoke`) en escritorio; Dexie/IndexedDB en desarrollo web. `saveFile` y `openExternal` abstraen las APIs nativas. |
| Sincronización | `src/cloud.ts`, `src/merge.ts` | Subida/bajada con fusión, transacciones de Firestore, cola con reintentos, fusión y papelera. |
| Archivos | `src/exports.ts`, `src/importer.ts` | Exportación a Excel/PDF con formato oficial; importación de Excel de trabajo. |
| Rostro | `src/face.ts`, `src/FaceIdentify.tsx` | Detección y comparación de rostro con `@vladmandic/face-api` (modelos locales en `public/models`). |
| Actualizador | `src/updater.ts` | Comprueba e instala actualizaciones firmadas con el plugin `updater` de Tauri. |
| Backend nativo | `src-tauri/src/lib.rs`, `src-tauri/scanner.ps1` | SQLite WAL, instantánea anterior, escáner WIA por PowerShell, plugins de diálogo/fs/opener/updater/instancia única. |
| Automatización | `scripts/release.mjs`, `scripts/native-smoke.mjs`, `scripts/export-firebase.mjs` y utilidades `scripts/check-*` / `inspect-*` | Empaquetado firmado, humo del ejecutable, exportación de respaldos y verificaciones operativas con Excel privados. |

## Flujo de datos local

1. Al abrir, `Root.tsx` monta `App.tsx` (en escritorio sin login).
2. `App.tsx` carga el estado con `loadState()` → `invoke('load_state')` → SQLite
   (`app_state`). Si no existe, arranca con `emptyState()` (22 módulos por defecto,
   centro `CENTRO DE SERVICIOS 3006 TUXPAN`).
3. Cada cambio se valida con `stateSchema` (Zod) y se guarda con `saveState()`;
   el backend escribe el JSON en `app_state` y conserva el anterior en
   `previous_state` dentro de una transacción.
4. `cloud.ts` programa la subida (`schedulePush`, con retraso) y `smartStart`
   fusiona al abrir. El estado local **siempre manda**; la nube es respaldo.
5. La vista web (`!native`) no tiene copia local: lee y escribe directamente
   contra Firestore y exige sesión con Firebase Auth.

## Sincronización con la nube

- **Modelo:** un único documento `cepa/principal` en Firestore (alumnos,
  solicitudes, ajustes, papelera, conflictos, lápidas e índice de documentos) y
  archivos en Cloud Storage bajo `documentos/{studentId}/{documentId}`.
- **Al abrir (`smartStart`):** descarga el documento (con tiempo límite de 20 s),
  lo convierte a `AppState`, lo fusiona con `mergeStates`, guarda el resultado y
  lo sube si hace falta. Si la red falla, la app sigue funcionando en local.
- **Al guardar (`schedulePush`):** sube los binarios pendientes y después ejecuta
  una **transacción** de Firestore: lee el documento actual, fusiona con lo local,
  escribe y devuelve el estado fusionado para que el escritorio lo adopte.
  Así una escritura nunca pisa un cambio hecho en otra computadora.
- **Mientras está abierta (`watchCloud`):** escucha cambios remotos y los
  incorpora; reintenta cada 2 minutos si hay error (`RETRY_MS = 120000`).
- **Fusión (`merge.ts`):**
  - Los campos vacíos (CURP, teléfono, correo, matrícula…) nunca pisan un valor
    capturado; se conserva el más reciente cuando ambos tienen datos distintos y
    la versión perdedora queda en **Conflictos**.
  - Las **lápidas** (`deleted`) impiden resucitar alumnos, solicitudes o
    documentos borrados a propósito.
  - La **papelera** guarda lo borrado 30 días (`TRASH_DAYS = 30`) con su ruta en
    Storage; se puede restaurar desde Configuración.
  - En solicitudes se fusionan las **filas por alumno**, se conservan folios y
    resultados, y solo desaparecen las filas anotadas en `removed`.
  - `findDuplicates` avisa de posibles duplicados por CURP, matrícula o nombre;
    nunca une registros por su cuenta.
- **Estado visible:** `cloud.ts` mantiene `cepa-cloud-status` en `localStorage`
  y notifica a la interfaz (barra lateral / Configuración).

## Backend Rust (Tauri)

Comandos expuestos (`invoke`):

| Comando | Qué hace |
|---|---|
| `load_state` | Devuelve el JSON de `app_state` (o `null`). |
| `load_previous_state` | Devuelve el JSON de `previous_state` (copia anterior). |
| `save_state` | Valida el JSON y escribe `app_state` + `previous_state` en una transacción. |
| `storage_location` | Ruta del archivo `cepa.sqlite` en `%APPDATA%\mx.cepa.control-escolar\`. |
| `list_scanners` | Enumera escáneres WIA disponibles (solo Windows). |
| `scan_document` | Ejecuta `scanner.ps1` y devuelve la imagen en base64. |

Detalles: `PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;` al abrir la base;
instancia única (`tauri-plugin-single-instance` enfoca la ventana existente);
plugins `dialog`, `fs`, `opener`, `updater`. Pruebas unitarias de Rust en el
mismo `lib.rs` (persistencia y recuperación de la instantánea previa).

## Actualización automática

- La app consulta `https://oficina-3006.web.app/updates/latest.json` (Firebase
  Hosting) y el plugin `updater` de Tauri compara versiones.
- Los paquetes se firman con la llave privada `~/.tauri/cepa.key` (fuera del
  repo); la pública está en `src-tauri/tauri.conf.json`.
- Solo se actualiza la instalación NSIS; el ejecutable portable se reemplaza a
  mano. El flujo completo de publicación está en
  [`operacion.md`](operacion.md#publicar-una-versión-nueva).

## Acceso y seguridad

- Escritorio: abre directo, sin contraseña (la máquina de la oficina es el
  perímetro). La nube exige usuario autenticado por reglas (`request.auth != null`).
- Web: login con correo y contraseña (Firebase Auth, `Login.tsx`/`auth.ts`) y
  recuperación de contraseña por correo.
- Reglas y despliegue de Firebase: [`firebase.md`](firebase.md).
- Política de datos y secretos: [`../SECURITY.md`](../SECURITY.md).

## Decisiones de diseño que conviene respetar

1. **El estado es un único snapshot JSON validado con Zod**; no hay ORM ni tablas
   por entidad. Cualquier campo nuevo debe ser opcional o tener valor por defecto
   para abrir respaldos anteriores (`stateSchema`).
2. **La nube nunca sobrescribe a ciegas:** toda escritura pasa por
   `runTransaction` + `mergeStates`.
3. **El identificador `mx.cepa.control-escolar` no cambia**: la base local vive
   en `%APPDATA%\mx.cepa.control-escolar\cepa.sqlite` y depende de él.
4. **El formato oficial de Excel/PDF se construye en `exports.ts`** con los
   catálogos de `domain.ts`; los nombres de persona responsable y centro salen de
   `settings`, no del código.
5. **La interfaz está en español** y usa textos en lenguaje llano; los errores
   técnicos se traducen antes de mostrarse (`authMessage`, `cloud.ts`).
