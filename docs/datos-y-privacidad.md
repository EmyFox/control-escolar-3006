# Datos y privacidad

Este sistema maneja **datos personales del alumnado**: nombre, matrícula, CURP,
teléfono, correo, fotografía y documentos del expediente (acta de nacimiento,
certificado, identificación). La política obligatoria está en
[`../SECURITY.md`](../SECURITY.md); este documento resume dónde vive cada dato y
cómo tratarlo.

## Dónde vive cada dato

| Dato | Dónde se guarda | ¿Cifrado? |
|---|---|---|
| Alumnos, solicitudes, ajustes, papelera, conflictos | SQLite local `%APPDATA%\mx.cepa.control-escolar\cepa.sqlite` | No (disco local de la oficina) |
| Copia anterior del estado (`previous_state`) | Mismo archivo SQLite | No |
| Respaldo en la nube | Firestore `cepa/principal` (índice, sin archivos) | HTTPS en tránsito; en reposo según Firebase/Google Cloud |
| Documentos (fotos, PDF) en la nube | Cloud Storage `documentos/{studentId}/{documentId}` | HTTPS en tránsito |
| Copia local de documentos en el snapshot | Mismo `AppState` (base64) | No |
| Respaldo JSON manual | Archivo que elige la persona usuaria | **No**; guardar en lugar privado |
| Estado de sincronización y preferencias | `localStorage` (solo estado, no datos de alumnos) | — |

## Qué sale del equipo

- **Nada** si el respaldo en la nube está apagado o no hay internet.
- Con la nube activa: el estado (alumnos, solicitudes, ajustes, papelera,
  conflictos, lápidas) al documento `cepa/principal` y los documentos a
  `documentos/…`, usando el proyecto de Firebase `oficina-3006`.
- La vista web no guarda copia local: lee y escribe directamente en Firestore y
  exige sesión con Firebase Auth.
- La app **no** envía datos a otros servicios. El reconocimiento facial se
  ejecuta en el equipo con modelos locales (`public/models`).
- Los enlaces de WhatsApp (`wa.me`) solo abren la aplicación de mensajería con un
  texto predefinido; el envío lo decide la persona usuaria.

## Reglas para quien desarrolla

1. **Nunca** subas `.env`, `*.xlsx`, `*.pdf`, `*.sqlite*`, respaldos
   (`CEPA-*.json`, `*RESPALDO*.json`), `local-data/`, `ENTREGA/`, `releases/` ni
   llaves al repositorio. Están en `.gitignore`; verifica con `git status
   --ignored` antes de cada commit.
2. En código, pruebas, capturas y documentación usa **datos sintéticos** (por
   ejemplo `ANA LÓPEZ`, matrícula `263000000000`, CURP con `XXX`). No copies
   nombres, CURP ni teléfonos reales.
3. Las credenciales de Firebase viven solo en `.env` (plantilla `.env.example`).
   La llave privada de firma vive fuera del proyecto (`~/.tauri/cepa.key`).
4. No agregues telemetría, analítica ni servicios externos sin autorización de
   la oficina y sin actualizar esta política.
5. Si un dato personal llega a un commit: elimina el archivo, **reescribe el
   historial** y avisa para rotar credenciales si aplica.

## Retención y borrado

- La **papelera** conserva lo borrado 30 días (`TRASH_DAYS = 30`) y después se
  vacía sola (`pruneState`). Los archivos de Storage asociados se eliminan al
  caducar.
- Los respaldos JSON y las copias de SQLite quedan bajo responsabilidad de la
  oficina: no los envíes por correo ni los guardes en servicios públicos.
- Para retirar el respaldo en la nube: Configuración → Respaldo en la nube →
  apagar el respaldo automático; el borrado definitivo del proyecto o de sus
  datos se hace desde la consola de Firebase con autorización de la oficina.

## Incidentes

No abras issues públicos con datos personales ni credenciales. Reporta por el
canal interno indicando qué se expuso, dónde y cuándo (ver `SECURITY.md`).
