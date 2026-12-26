# Historial de versiones

Formato `MAYOR.MENOR.PARCHE`. Las tres versiones (`package.json`,
`src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`) siempre coinciden.

## v0.5.7 — 2026-10-21

Blindaje de la sincronización: ningún cambio se pierde, ni con internet ni sin él.

- **Escritura atómica.** Subir los archivos primero y después leer + fusionar +
  escribir dentro de una transacción de Firestore. Si otra computadora guardó en
  medio, la operación se repite con los datos frescos: se cierra la ventana en la
  que una escritura podía borrar un cambio ajeno.
- **Papelera de 30 días.** Lo que se borra se guarda completo (alumno o solicitud)
  y se puede restaurar desde Configuración. Los documentos de un alumno se
  recuperan con él. La papelera se vacía sola al mes.
- **Conflictos a la vista.** Cuando dos equipos capturaron valores distintos del
  mismo dato, se conserva la versión más reciente y la otra queda en
  **Datos borrados y conflictos** para elegir con un clic.
- **Solicitudes por fila.** Al guardar una solicitud se suman las filas que otra
  computadora agregó, se conservan folios y resultados, y solo desaparecen las
  filas que se quitaron a propósito (quedan marcadas en `removed`).
- **Todos los equipos quedan iguales.** Después de subir, el escritorio adopta el
  resultado fusionado de la nube sin volver a subirlo.
- **Aviso de posibles duplicados** por CURP, matrícula o nombre. No une nada solo.
- La versión web trabaja siempre contra la nube, sin copia local, y sin pedir
  confirmación para guardar.

## v0.5.6 — 2026-10-21

Corrección de emergencia: al abrir la aplicación en otra computadora los alumnos
aparecían sin CURP, teléfono ni correo.

- **La nube se fusiona, ya no se reemplaza.** Al abrir, cada equipo une sus datos
  con el respaldo: nunca se pierde un registro y un CURP, teléfono, correo o
  matrícula vacíos jamás pisan uno capturado. La fusión se repite sola y es
  idempotente, así que el respaldo no puede quedar congelado.
- **Fin del bloqueo por conteos.** El envío automático ya no se niega cuando la
  nube tiene más alumnos: eso dejaba el respaldo detenido sin avisar. Ahora se
  fusiona y se sube el resultado.
- **Sincronización en vivo.** Mientras la app está abierta escucha el respaldo;
  si otra computadora publica datos más completos, se incorporan solos.
- **Reintento automático.** Si la red o la nube fallan, se reintenta cada dos
  minutos sin que el operador haga nada.
- **El estado del respaldo se ve siempre** en la barra lateral y con un aviso en
  lenguaje llano cuando lleva días atrasado; antes solo se veía en Configuración.
- **Borrados respetados con lápidas.** La fusión no resucita alumnos, solicitudes
  ni documentos eliminados a propósito.
- **Recuperar versión anterior** en Configuración: usa la copia previa que SQLite
  guarda de cada cambio.
- Las versiones del respaldo incluyen `appVersion` y conteos de CURP, teléfono y
  correo para verificar el estado sin molestar a la oficina.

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
