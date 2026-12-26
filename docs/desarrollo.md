# Desarrollo

## Requisitos

| Herramienta | Versión / nota |
|---|---|
| Node.js | 20 o superior (recomendado 22 LTS). |
| npm | 10 o superior. |
| Rust | Toolchain estable + Visual Studio C++ Build Tools (prerrequisitos de Tauri 2 para Windows). |
| WebView2 | Runtime de Microsoft Edge (el instalador NSIS lo verifica). |
| Google Chrome | Solo para las pruebas E2E (Playwright usa `channel: 'chrome'`). |

Guía oficial de prerrequisitos: <https://v2.tauri.app/start/prerequisites/>.

## Puesta en marcha

```powershell
npm ci                        # Dependencias exactas del lockfile
Copy-Item .env.example .env   # Una sola vez; coloca las credenciales de Firebase
npm run dev                   # Vista de navegador en http://127.0.0.1:1420
npm run tauri -- dev          # Aplicación de escritorio en desarrollo
```

Sin `.env` la app abre y trabaja en local con normalidad; solo el respaldo en la
nube queda desactivado con un aviso claro (la vista web sí necesita `.env` y
sesión de Firebase Auth).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor Vite en `127.0.0.1:1420` (vista web, IndexedDB). |
| `npm run dev:lan` | Igual, escuchando en la red local (`0.0.0.0`) para probar desde otro equipo. |
| `npm run build` | `tsc -b && vite build`; borra `dist/` (y con él `dist/updates/`, ver abajo). |
| `npm run preview` | Sirve `dist/` localmente. |
| `npm run tauri -- dev` | Escritorio Tauri en desarrollo. |
| `npm run tauri -- build` | Compila el escritorio (el flujo de publicación usa `release`). |
| `npm run release -- "notas"` | Compila, firma el instalador NSIS, copia a `ENTREGA/`, archiva en `releases/<versión>/` y genera `dist/updates/latest.json`. |
| `npm test` | Pruebas unitarias con Vitest (`src/*.test.ts`). |
| `npm run test:e2e` | Pruebas Playwright (`tests/*.spec.ts`) contra `npm run dev` con Chrome. |
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Pruebas del backend Rust. |

> ⚠️ **Nunca publiques con `npm run build` + `firebase deploy`.** `npm run build`
> borra `dist/updates/` y las apps instaladas dejan de encontrar actualizaciones.
> Para publicar usa `npm run release` y después `firebase deploy --only hosting`
> (ver [`operacion.md`](operacion.md#publicar-una-versión-nueva)).

## Estructura del repositorio

```text
├── src/                    Frontend React + TypeScript
│   ├── App.tsx             Vistas y orquestación principal
│   ├── Root.tsx            Decide escritorio vs. login web
│   ├── domain.ts           Esquemas Zod, catálogos y reglas de negocio
│   ├── domain.test.ts      Pruebas de dominio e importación (26)
│   ├── merge.ts            Fusión de estados, papelera, conflictos
│   ├── merge.test.ts       Pruebas de fusión (17)
│   ├── cloud.ts            Firestore/Storage: subida, bajada, reintentos
│   ├── storage.ts          SQLite (Tauri) / IndexedDB (web dev) y archivos
│   ├── exports.ts          Excel y PDF oficiales / expediente
│   ├── importer.ts         Importación de Excel de trabajo
│   ├── face.ts             Recorte y comparación de rostro
│   ├── updater.ts          Actualización firmada (plugin updater)
│   ├── RequestEditor.tsx · Dossier.tsx · Settings.tsx · QuickScan.tsx · FaceIdentify.tsx · StudentForm.tsx · Login.tsx
│   └── components.tsx · styles.css · ui-polish.css
├── src-tauri/              Backend Rust y configuración Tauri
│   ├── src/lib.rs          SQLite WAL, comandos, escáner WIA, updater
│   ├── scanner.ps1         Puente WIA por PowerShell
│   ├── tauri.conf.json     Versión, identificador, ventana, updater
│   └── Cargo.toml          Paquete Rust
├── scripts/                Automatización y utilidades operativas
│   ├── release.mjs         Flujo de release firmado
│   ├── native-smoke.mjs    Humo del ejecutable debug con datos aislados
│   ├── export-firebase.mjs Subir/bajar/estado del respaldo JSON
│   └── check-*.mjs, inspect-*.mjs, *-consolidado.*, dump-excels.mjs, …  (uso interno)
├── tests/                  Playwright: layout.spec.ts, workflow.spec.ts
├── public/                 Modelos de rostro y plantillas (sin datos)
├── docs/                   Esta documentación
├── firestore.rules · storage.rules · cors.json · firebase.json
├── netlify.toml            Despliegue web opcional
└── AGENTS.md               Reglas para agentes de IA
```

## Pruebas

- **Unitarias (Vitest):** `src/domain.test.ts` (reglas de dominio, búsqueda,
  etapas, CURP, importación real si están los Excel privados — se omite sola si
  no están) y `src/merge.test.ts` (fusión, lápidas, papelera, conflictos,
  duplicados). Al día: **43 pruebas**.
- **E2E (Playwright):** `tests/layout.spec.ts` y `tests/workflow.spec.ts` con
  Chrome, viewport 1440×1000, nube apagada (`cepa-cloud-enabled=0`) y servidor
  `npm run dev` en `127.0.0.1:1420`. Cubren navegación, alta, solicitud y
  exportación con datos sintéticos; no usan el escáner ni reconocimiento facial
  real.
- **Rust:** `#[cfg(test)]` en `src-tauri/src/lib.rs` (persistencia, instantánea
  previa, extracción de JSON del escáner).

Antes de cerrar un cambio, ejecuta:

```powershell
npm run build
npm test
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

## Convenciones

- **Dominio primero:** todo dato nuevo se declara en `domain.ts` (Zod) con valor
  por defecto o `.optional()` para no romper respaldos anteriores. `stateSchema`
  es la barrera de entrada de cualquier JSON.
- **Un solo snapshot:** no añadas tablas ni claves sueltas; el estado es
  `AppState` y su versión es `1`.
- **Errores para personas:** en la interfaz se muestran mensajes en español
  llano; los códigos técnicos se traducen antes (`authMessage`, `cloud.ts`).
- **Privacidad:** no escribas nombres reales, CURP ni datos de alumnos en el
  código, pruebas ni documentación. Usa datos sintéticos.
- **Accesibilidad:** controles de al menos 48 px, foco visible, letra grande y
  alto contraste; cualquier cambio visual debe respetar `ui-polish.css`.
- **Rutas y archivos nativos:** todo lo que cruce a Tauri pasa por `storage.ts`
  (`saveFile`, `openExternal`, `native`), no llames a `invoke` desde los
  componentes.
- **Idioma:** código y documentación en español; nombres de funciones y tipos en
  inglés cuando ya es la convención del archivo (`AppState`, `mergeStates`).

## Scripts operativos

Los `scripts/check-*.mjs`, `inspect-*.mjs`, `sense-check*.mjs`,
`dump-excels.mjs`, `contrast-excels.mjs`, `build-consolidado.mjs`,
`publish-consolidado.mjs`, `prepare-template.mjs`, `validate-consolidado.ts`,
`verify-cloud.mjs` e `inspect.py` son **herramientas internas** que se usaron
para migrar/verificar los Excel reales de la oficina. Muchas leen `.xlsx`
privados de la raíz (ignorados por git) y no forman parte del runtime. Si no
estás migrando datos, no las necesitas. `export-firebase.mjs`, `release.mjs` y
`native-smoke.mjs` sí son de uso corriente.

## Publicar una versión

Resumen (el detalle está en [`operacion.md`](operacion.md#publicar-una-versión-nueva)):

1. Sube la versión en **los tres** archivos: `package.json`,
   `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`.
2. `npm run release -- "Qué cambió en esta versión"`.
3. `git tag vX.Y.Z && git push origin vX.Y.Z`.
4. `firebase deploy --only hosting` (requiere autorización explícita: sobrescribe
   el sitio público).
5. Verifica `latest.json` **y el hash del instalador** contra
   `releases/<versión>/`.
