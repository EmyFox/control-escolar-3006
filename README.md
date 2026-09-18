# OFICINA 3006 · Control Escolar

Aplicación de escritorio para Windows que gestiona las **solicitudes de examen y los
expedientes del alumnado** de la **Oficina 3006 de Preparatoria Abierta, Tuxpan,
Veracruz**.

Pensada para el trabajo diario de control escolar: captura de alumnos, armado de
solicitudes por etapa y sede, exportación a Excel y PDF con el formato oficial,
expediente digital con escáner, y respaldo automático en la nube. Funciona **sin
internet**: los datos viven en la computadora de la oficina y Firebase opera solo
como respaldo.

> **Aviso de privacidad:** este repositorio no contiene datos de alumnos. Los Excel
> de trabajo, respaldos, instaladores y credenciales están excluidos a propósito
> (ver `SECURITY.md` y `.gitignore`).

## Qué hace

- **Alumnos y expedientes:** alta con matrícula, CURP, teléfono, sede y notas;
  inscripción sin matrícula; foto de identificación; expediente con documentos
  JPG, PNG y PDF, reordenamiento y expediente PDF con portada.
- **Escáner:** adquisición directa desde el cristal con Windows Image Acquisition
  (WIA), verificado con Epson L3250/L3251, más modo automático documento por
  documento y adjunto manual como alternativa.
- **Solicitudes por etapa/sede:** hoja de captura estilo Excel, folio por alumno,
  recibo general, tarifa de $101 por examen con cálculo automático (respeta el
  importe manual), estados Borrador / Solicitada / Cerrada y resultados por módulo
  (Aprobado, No aprobado, No presentado, Pendiente).
- **Exportación oficial:** Excel con fórmulas, matrícula y folios como texto (conserva
  ceros iniciales) y PDF horizontal tamaño legal con logos, notas y firmas.
  Persona responsable: se configura en **Configuración → Datos predeterminados** y se
  imprime en el Excel y el PDF; centro predeterminado:
  **CENTRO DE SERVICIOS 3006 TUXPAN**.
- **Respaldo en la nube (Firebase):** la terminal local siempre manda; cada guardado
  se sube solo y un equipo vacío recupera el respaldo al abrir. Sin internet la app
  trabaja igual y se pone al día después.
- **Actualización automática:** la app instalada se actualiza sola desde
  `https://oficina-3006.web.app/updates/latest.json` (paquetes firmados). Solo con
  la versión instalada por NSIS; el ejecutable portable se reemplaza a mano.
- **Accesibilidad:** letra grande, alto contraste, controles de al menos 48 px y foco
  visible reforzado.

## Tecnología

| Capa | Stack |
|---|---|
| Escritorio | Tauri 2 + Rust (SQLite con WAL, instancia única, puente WIA vía PowerShell) |
| Interfaz | React 19 + TypeScript + Vite |
| Documentos | ExcelJS, PDF-lib, JSZip |
| Nube (respaldo) | Firebase: Firestore (datos) + Cloud Storage (documentos) |
| Reconocimiento facial | `@vladmandic/face-api` (segundo plano, no bloquea) |

La vista web (`npm run dev`) es solo de desarrollo y usa IndexedDB; está separada
de la app de escritorio, que guarda `cepa.sqlite` en
`%APPDATA%\mx.cepa.control-escolar\`. El identificador de la app es
`mx.cepa.control-escolar`: los datos **no** cambian al renombrar la aplicación.

## Instalación (personal de la oficina)

1. Descarga el instalador desde **Releases** (o usa el que te entregue la oficina):
   `OFICINA-3006-Control-Escolar-Instalador.exe`.
2. Instálalo en la computadora de la oficina (requiere WebView2, el instalador lo
   verifica). Si tenías la versión anterior «CEPA Control Escolar», desinstálala
   desde Configuración de Windows: los datos **no** se pierden.
3. En **Configuración**, revisa el centro y la sede habitual.
4. Crea respaldos periódicos desde **Configuración → Crear respaldo** y guárdalos
   en un lugar privado (contienen datos personales sin cifrar).

Los instaladores **no** se publican en este repositorio; se generan con
`npm run release` y se reparten desde Releases o por los canales de la oficina.

## Desarrollo

Requisitos: Node.js, Rust y Visual Studio C++ Build Tools (ver
[Tauri para Windows](https://v2.tauri.app/start/prerequisites/)).

```powershell
npm ci                      # Instalar dependencias (obligatorio antes de compilar)
Copy-Item .env.example .env # Una sola vez: coloca las credenciales Firebase en .env
npm run dev                 # Vista de navegador en http://127.0.0.1:1420
npm run tauri -- dev        # Aplicación de escritorio en desarrollo
npm run build               # TypeScript + Vite (borra dist/)
npm test                    # Pruebas unitarias (vitest)
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

Notas:

- Sin el archivo `.env`, la app abre y trabaja en local con normalidad; solo el
  respaldo en la nube queda desactivado con un aviso claro. El `.env` nunca se
  publica (ver `.env.example`).
- La prueba de importación real usa los Excel privados de la oficina y **se omite
  sola** cuando no están presentes; el resto de pruebas usa datos sintéticos.
- Scripts útiles: `node --env-file=.env scripts/export-firebase.mjs estado`
  (ver qué hay en la nube), `scripts/release.mjs` (empaquetar y firmar),
  `scripts/native-smoke.mjs` (humo del ejecutable debug con datos aislados).

## Publicar una versión nueva

Las tres versiones deben coincidir: `package.json`, `src-tauri/Cargo.toml` y
`src-tauri/tauri.conf.json`. El actualizador compara la de `tauri.conf.json`.

```powershell
# 1. Subir la versión en los tres archivos
# 2. Compilar, firmar y armar el manifiesto:
npm run release -- "Qué cambió en esta versión"
# 3. Crear el tag y publicarlo en GitHub:
git tag vX.Y.Z; git push origin vX.Y.Z
# 4. Publicar el sitio de actualizaciones (requiere autorización: sobrescribe el sitio público):
firebase deploy --only hosting
```

> **Nunca publiques con `npm run build` + `firebase deploy`.** `npm run build`
> borra `dist/updates/` y las apps instaladas dejarían de encontrar actualizaciones
> sin ningún aviso. Usa siempre `npm run release` + `firebase deploy`. El detalle
> completo del flujo (incluida la verificación del hash del instalador) está en
> `AGENTS.md`.

## Estructura relevante

- `src/` — interfaz React (`App.tsx`, `RequestEditor.tsx`, `Dossier.tsx`,
  `Settings.tsx`), dominio y validaciones (`domain.ts`), importador Excel
  (`importer.ts`), exportadores (`exports.ts`), nube (`cloud.ts`, `firebase.ts`).
- `src-tauri/src/lib.rs` — backend Rust (SQLite, escáner WIA, plugin updater).
- `src-tauri/tauri.conf.json` — manifiesto (versión, identificador, clave pública
  del actualizador y URL del manifiesto).
- `scripts/release.mjs` — compila, firma, archiva en `releases/<versión>/` y
  escribe `dist/updates/latest.json`.
- `firestore.rules` / `storage.rules` — reglas del respaldo (solo personal
  autenticado). Procedimiento en `REGLAS-FIREBASE.md`.
- `CHANGELOG.md` — historial versionado. `SECURITY.md` — política de datos.

## Licencia

GPL-3.0 (ver `LICENSE`). Si otra oficina o plantel adapta este sistema, sus mejoras
deben compartirse bajo la misma licencia.
