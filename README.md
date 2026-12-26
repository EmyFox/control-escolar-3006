# Oficina 3006 · Control Escolar

Aplicación de escritorio para Windows que gestiona las **solicitudes de examen**
y los **expedientes del alumnado** de la **Oficina 3006 de Preparatoria Abierta,
Tuxpan, Veracruz**.

Pensada para el trabajo diario de control escolar: captura de alumnos, armado de
solicitudes por etapa y sede, exportación a Excel y PDF con el formato oficial,
expediente digital con escáner y respaldo automático en la nube. Funciona **sin
internet**: los datos viven en la computadora de la oficina y Firebase opera
solo como respaldo.

> **Privacidad:** este repositorio no contiene datos de alumnos. Los Excel de
> trabajo, respaldos, instaladores y credenciales están excluidos a propósito
> (ver [`SECURITY.md`](SECURITY.md) y `.gitignore`).

**Repositorio:** `EmyFox/control-escolar-3006` · **App:** Tauri 2 + React 19 + TypeScript + SQLite · **Licencia:** uso con permiso (ver [`LICENSE`](LICENSE))

## Funcionalidades

- **Alumnos y expedientes** — alta con matrícula, CURP, teléfono, sede y notas;
  inscripción sin matrícula; foto de identificación; documentos JPG, PNG y PDF;
  expediente PDF con portada.
- **Escáner** — adquisición directa por Windows Image Acquisition (WIA),
  verificado con Epson L3250/L3251; modo automático documento por documento y
  adjunto manual como alternativa.
- **Solicitudes por etapa y sede** — hoja de captura estilo Excel, folio por
  alumno, recibo general, tarifa de $101 por examen (respeta el importe manual),
  estados Borrador / Solicitada / Cerrada y resultados por módulo.
- **Exportación oficial** — Excel con fórmulas (matrícula y folios como texto) y
  PDF horizontal tamaño legal con logos, notas y firmas; la persona responsable
  y el centro se configuran en **Configuración → Datos predeterminados**.
- **Respaldo en la nube (Firebase)** — la terminal local siempre manda; cada
  guardado se sube solo y un equipo vacío recupera el respaldo al abrir. Sin
  internet la app trabaja igual y se pone al día después.
- **Sincronización segura** — fusión sin pérdida de datos, papelera de 30 días,
  conflictos visibles, lápidas para borrados y aviso de posibles duplicados.
- **Actualización automática** — la app instalada se actualiza sola desde
  `https://oficina-3006.web.app/updates/latest.json` con paquetes firmados.
- **Accesibilidad** — letra grande, alto contraste, controles de al menos 48 px y
  foco visible reforzado.

## Retos técnicos del proyecto

- **Sincronización offline-first sin pérdida de datos:** cada escritura en la
  nube es una transacción de Firestore que lee, fusiona (`merge.ts`) y escribe;
  los campos vacíos nunca pisan datos capturados, las lápidas impiden resucitar
  borrados y los conflictos quedan visibles para resolverse con un clic.
- **Escritorio nativo con Tauri 2 + Rust:** SQLite en modo WAL con instantánea
  anterior para deshacer, instancia única, escáner WIA por PowerShell,
  actualizador firmado y compilación NSIS.
- **Exportación oficial:** plantilla Excel con fórmulas y OOXML (ExcelJS),
  conservando matrícula y folios como texto, y PDF legal horizontal con
  `pdf-lib`.
- **Calidad:** 43 pruebas unitarias (Vitest), 3 pruebas Rust y pruebas E2E con
  Playwright; compilación TypeScript estricta.
- **Privacidad por diseño:** el repositorio excluye Excel reales, respaldos,
  instaladores y credenciales; los datos personales viven en la oficina.

## Tecnología

| Capa | Stack |
|---|---|
| Escritorio | Tauri 2 + Rust (SQLite con WAL, instancia única, puente WIA vía PowerShell) |
| Interfaz | React 19 + TypeScript + Vite |
| Documentos | ExcelJS, PDF-lib, JSZip |
| Nube (respaldo) | Firebase: Firestore (datos) + Cloud Storage (documentos) + Auth (versión web) |
| Reconocimiento facial | `@vladmandic/face-api` (local, en segundo plano, no bloquea) |
| Pruebas | Vitest (unidad), Playwright (E2E), pruebas Rust |

La vista web (`npm run dev`) es solo de desarrollo y usa IndexedDB; la versión
web publicada trabaja siempre contra la nube y pide sesión. La app de escritorio
guarda `cepa.sqlite` en `%APPDATA%\mx.cepa.control-escolar\`. El identificador
`mx.cepa.control-escolar` **no cambia** al renombrar la aplicación: los datos de
la oficina dependen de él.

## Instalación (personal de la oficina)

1. Consigue el instalador `OFICINA-3006-Control-Escolar-Instalador.exe` (se
   reparte por los canales internos o desde **Releases**; los instaladores no se
   guardan en el repositorio).
2. Instálalo en la computadora de la oficina (requiere WebView2; el instalador
   lo verifica). Si tenías «CEPA Control Escolar», desinstálala: los datos **no**
   se pierden.
3. Revisa en **Configuración** el centro, la sede habitual y la persona
   responsable.
4. Crea respaldos periódicos desde **Configuración → Crear respaldo** y guárdalos
   en un lugar privado (contienen datos personales sin cifrar).

## Desarrollo

Requisitos: Node.js 20+ (recomendado 22 LTS), Rust y Visual Studio C++ Build
Tools (ver [Tauri para Windows](https://v2.tauri.app/start/prerequisites/)).

```powershell
npm ci                        # Instalar dependencias (obligatorio antes de compilar)
Copy-Item .env.example .env   # Una sola vez: credenciales Firebase locales
npm run dev                   # Vista de navegador en http://127.0.0.1:1420
npm run tauri -- dev          # Aplicación de escritorio en desarrollo
npm run build                 # TypeScript + Vite (borra dist/)
npm test                      # Pruebas unitarias (vitest)
npm run test:e2e              # Pruebas E2E (Playwright + Chrome)
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

Sin `.env` la app abre y trabaja en local; solo el respaldo en la nube queda
desactivado con un aviso claro. La prueba de importación real usa los Excel
privados de la oficina y **se omite sola** cuando no están presentes; el resto
de pruebas usa datos sintéticos.

> ⚠️ **Nunca publiques con `npm run build` + `firebase deploy`.** `npm run build`
> borra `dist/updates/` y las apps instaladas dejarían de encontrar
> actualizaciones. Usa siempre `npm run release` + `firebase deploy`; el flujo
> completo está en [`docs/operacion.md`](docs/operacion.md#publicar-una-versión-nueva).

## Documentación

| Documento | Contenido |
|---|---|
| [`docs/README.md`](docs/README.md) | Índice de la documentación |
| [`docs/arquitectura.md`](docs/arquitectura.md) | Capas, módulos, backend Rust, sincronización y actualizador |
| [`docs/modelo-de-datos.md`](docs/modelo-de-datos.md) | `AppState`, SQLite, Firestore, Storage y formatos de exportación |
| [`docs/datos-y-privacidad.md`](docs/datos-y-privacidad.md) | Ciclo de vida de los datos personales |
| [`docs/desarrollo.md`](docs/desarrollo.md) | Puesta en marcha, comandos, pruebas y convenciones |
| [`docs/operacion.md`](docs/operacion.md) | Instalación, respaldos, actualizaciones y publicación de versiones |
| [`docs/firebase.md`](docs/firebase.md) | Proyecto de Firebase, reglas, CORS y exportación de respaldos |
| [`docs/verificacion-ui.md`](docs/verificacion-ui.md) | Revisión de interfaz (septiembre 2026, histórico) |
| [`SECURITY.md`](SECURITY.md) | Política de seguridad y privacidad (obligatoria) |
| [`CHANGELOG.md`](CHANGELOG.md) | Historial de versiones |
| [`AGENTS.md`](AGENTS.md) | Reglas para agentes de IA que trabajen en el repositorio |

## Estructura

```text
src/          React + TypeScript (vistas, dominio, nube, exportación)
src-tauri/    Backend Rust (SQLite, escáner WIA, updater) y configuración Tauri
scripts/      release.mjs (empaquetado firmado), native-smoke.mjs, export-firebase.mjs
tests/        Pruebas E2E de Playwright
public/       Modelos de rostro y plantillas (sin datos)
docs/         Documentación técnica y operativa
```

## Licencia

**Uso con permiso — todos los derechos reservados.** Ver [`LICENSE`](LICENSE).
El código se publica únicamente para consulta y evaluación de portafolio;
cualquier uso (comercial, institucional, interno o en producción), copia,
modificación o distribución requiere autorización previa y por escrito del
autor. Las dependencias de terceros conservan sus propias licencias.
