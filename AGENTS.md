# AGENTS.md

Instrucciones para agentes de IA que trabajen en este repositorio.

## Contexto del proyecto

OFICINA 3006 CONTROL ESCOLAR: aplicación de escritorio para Windows construida con Tauri 2,
React 19, TypeScript y SQLite. Los datos viven en esta computadora y Firebase opera
como respaldo en la nube. La vista web (`npm run dev`) es solo de desarrollo y usa
IndexedDB; está separada de la app de escritorio.

Comunicación con el usuario en español formal. Preserva las convenciones y el diseño
existentes antes de proponer cambios.

Documentación de referencia: `README.md` (entrada), `docs/arquitectura.md` (capas,
módulos, nube), `docs/modelo-de-datos.md` (`AppState`, SQLite, Firestore, Storage),
`docs/desarrollo.md` (comandos, pruebas, convenciones), `docs/operacion.md` (instalación,
respaldos, releases) y `docs/firebase.md` (reglas y proyecto). Si cambias código o
flujo, actualiza el documento que corresponda en `docs/`.

## Comandos de trabajo

```powershell
npm ci                      # Instalar dependencias (obligatorio antes de compilar)
Copy-Item .env.example .env # Una sola vez: credenciales Firebase locales (nunca se publican)
npm run dev                 # Vista de navegador en http://127.0.0.1:1420
npm run tauri -- dev        # Aplicación de escritorio en desarrollo
npm run build               # TypeScript + Vite (borra dist/)
npm test                    # Pruebas unitarias (vitest)
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

Antes de dar por terminado un cambio, ejecuta `npm run build`, `npm test` y
`cargo test --manifest-path src-tauri/Cargo.toml --lib`.

## Publicar una versión nueva (actualización automática)

La app instalada se actualiza sola contra el manifiesto
`https://oficina-3006.web.app/updates/latest.json`. El usuario nunca vuelve a
descargar el instalador.

```powershell
# 1. Subir la versión en LOS TRES archivos (deben coincidir):
#    - package.json
#    - src-tauri/Cargo.toml
#    - src-tauri/tauri.conf.json
# 2. Compilar, firmar y armar el manifiesto:
npm run release -- "Qué cambió en esta versión"
# 3. Publicar en Firebase Hosting:
firebase deploy --only hosting
```

`npm run release` hace todo el trabajo: compila, firma el instalador NSIS, copia el
instalador y el ejecutable a `ENTREGA/`, archiva el paquete y su firma en
`releases/<versión>/`, y escribe `dist/updates/latest.json` con la versión, la firma
y la URL del paquete.

### Verificación posterior a publicar

```powershell
Invoke-WebRequest "https://oficina-3006.web.app/updates/latest.json" -UseBasicParsing
```

Debe responder 200, `Cache-Control: no-cache` y el JSON con la versión nueva, su
firma y la URL del instalador. Comprueba además que la firma de `latest.json`
coincide con `releases/<versión>/*.sig` y que la versión coincide en los tres
archivos y en el manifiesto.

**Comprueba siempre el hash del instalador publicado**, no solo la firma:

```powershell
Invoke-WebRequest "https://oficina-3006.web.app/updates/cepa-control-escolar_<versión>_x64-setup.exe" -OutFile "$env:TEMP\prod.exe" -UseBasicParsing
(Get-FileHash "$env:TEMP\prod.exe").Hash
(Get-FileHash "releases\<versión>\cepa-control-escolar_<versión>_x64-setup.exe").Hash
```

Deben coincidir. La firma por sí sola no lo detecta: el manifiesto puede llevar
la versión nueva con el paquete viejo y su firma vieja, y entonces la app se
instala a sí misma la versión anterior en un bucle. `scripts/release.mjs` filtra
el instalador por número de versión porque `bundle/nsis/` conserva los paquetes
de versiones anteriores.

## Reglas críticas

- **Nunca publiques con `npm run build` + `firebase deploy`.** `npm run build` borra
  `dist/updates/` y las apps instaladas dejarían de encontrar actualizaciones, sin
  ningún aviso. Publica siempre con `npm run release` seguido de `firebase deploy`.
- **La clave privada de firma es irremplazable.** Está en
  `%USERPROFILE%\.tauri\cepa.key`, fuera del repositorio. Nunca la compartas, la
  imprimas ni la subas a ningún sitio. Si se pierde, ningún equipo ya instalado
  podrá volver a actualizarse.
- La clave pública correspondiente vive en `src-tauri/tauri.conf.json`
  (`plugins.updater.pubkey`) y debe coincidir con `cepa.key.pub`.
- Las tres versiones (`package.json`, `src-tauri/Cargo.toml`,
  `src-tauri/tauri.conf.json`) deben coincidir; el updater compara la de
  `tauri.conf.json`.
- La actualización automática solo funciona con la app instalada mediante el
  instalador NSIS. El ejecutable portable no se autoactualiza.
- **Publicar es una acción externa.** El deploy sobrescribe el sitio público
  `oficina-3006.web.app`: solicita autorización explícita antes de ejecutarlo.

## Estructura relevante

- `docs/`: documentación técnica y operativa (índice en `docs/README.md`).
- `src/updater.ts`: módulo de actualización (revisión automática al abrir y manual).
- `src/Settings.tsx`: tarjeta «Actualizaciones» con el interruptor y el botón de búsqueda.
- `scripts/release.mjs`: compila, firma, arma `latest.json` y prepara el despliegue.
- `firebase.json`: cabeceras de caché para `/updates/latest.json` y `/updates/*.exe`.
- `src-tauri/src/lib.rs`: backend Rust (SQLite, escáner WIA, plugin updater).
- `ENTREGA/`: instalador y ejecutable para repartir (se regeneran con `npm run release`).
  - `OFICINA-3006-Control-Escolar-Instalador.exe` y `OFICINA-3006-Control-Escolar.exe`.
  - `CEPA-DATOS-RESPALDO.json`: respaldo de datos listo para restaurar sin depender de la nube.
- El identificador de la app sigue siendo `mx.cepa.control-escolar`: los datos viven en
  `%APPDATA%\mx.cepa.control-escolar\cepa.sqlite` y **no** cambian al renombrar la app.
