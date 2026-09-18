# Historial de versiones

Formato `MAYOR.MENOR.PARCHE`. Las tres versiones (`package.json`,
`src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`) siempre coinciden.

## v0.5.4 — 2026-09-18

Privacidad: el nombre de la persona responsable deja de estar escrito en el
código y pasa a capturarse en **Configuración → Datos predeterminados** (vive en
los datos locales de la oficina, no en el repositorio). Los respaldos anteriores
se abren sin cambios: el campo se completa solo y la oficina lo escribe una vez.

## v0.5.3 — 2026-09-18

Primera versión publicada en GitHub como repositorio público de la Oficina 3006.

- Sistema completo de control escolar: alumnos, solicitudes por etapa/sede,
  exportación a Excel y PDF con formato oficial, expedientes con escáner WIA y
  respaldo en Firebase.
- Endurecimiento para publicación: credenciales Firebase movidas a variables de
  entorno (`.env`), reglas de Firestore y Storage solo para personal autenticado,
  y exclusión de Excel, respaldos, instaladores y credenciales del repositorio.
- Documentación pública: README, SECURITY, REGLAS-FIREBASE y este historial.

## Versiones anteriores (uso interno de la oficina, sin registro público)

Historial resumido del trabajo previo en la terminal de la oficina:

- **0.5.x** — Actualización automática con paquetes firmados, instalador NSIS y
  manifiesto en Firebase Hosting.
- **0.4.x** — Respaldo en la nube (Firestore + Storage), terminal principal y
  protección contra reemplazo accidental del respaldo.
- **0.3.x** — Expedientes digitales: escáner WIA (Epson L3250), galería,
  expediente PDF y reconocimiento facial en segundo plano.
- **0.2.x** — Solicitudes: hoja de captura por etapas, folio por alumno, tarifa
  $101, estados, resultados e importación desde Excel.
