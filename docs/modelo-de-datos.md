# Modelo de datos

El estado completo de la oficina es **un objeto `AppState`** (versión `1`)
validado con Zod en `src/domain.ts`. Se guarda como JSON en SQLite y se replica
en Firestore para respaldo.

## `AppState`

| Campo | Tipo | Descripción |
|---|---|---|
| `version` | `1` (literal) | Versión del esquema. |
| `students` | `Student[]` | Alumnos y sus datos personales. |
| `requests` | `ExamRequest[]` | Solicitudes por etapa y sede, con sus filas (`entries`). |
| `documents` | `StudentDocument[]` | Documentos del expediente (imágenes/PDF en base64) + su ruta en Storage. |
| `deleted` | `{students, requests, documents}` | **Lápidas**: ids borrados a propósito. La fusión no los resucita. |
| `trash` | `{students, requests, documents}` | **Papelera**: registros borrados completos, con fecha `at`. Se conserva 30 días. |
| `conflicts` | `{students, requests}` | Versiones perdedoras de la fusión (`winner`, `loser`, `fields`, `at`). |
| `settings` | `{center, site, responsible, subjects[22]}` | Valores predeterminados de la oficina. El nombre de la persona responsable vive aquí, no en el código. |
| `updatedAt` | ISO-8601 | Última modificación. |

### `Student`

| Campo | Regla |
|---|---|
| `id` | UUID. |
| `name` | Obligatorio, 1–100 caracteres. |
| `enrollment` | Matrícula libre (texto, puede ir vacía o repetirse). |
| `curp`, `phone`, `email`, `site`, `notes` | Opcionales. `notes` hasta 5000 caracteres. |
| `face` | Vector opcional de 128 números (descriptor de rostro). |
| `createdAt` / `updatedAt` | ISO-8601. |

### `ExamRequest` y `Entry`

| Campo de `ExamRequest` | Regla |
|---|---|
| `stage` | Etapa con formato `AAMM-A` o `AAMM-B` (p. ej. `2610-A` = octubre 2026). |
| `center`, `site`, `receipt` | Centro de servicios, sede y recibo. |
| `status` | `Borrador` · `Solicitada` · `Cerrada` (la interfaz muestra “Enviada”). |
| `entries` | Filas de la solicitud (una por alumno, sin repetidos). |
| `removed` | Ids de alumnos quitados a propósito; no vuelven al fusionar. |
| `unsaved` | Marca informativa: se salió sin pulsar Guardar. |
| `createdAt` / `updatedAt` | ISO-8601. |

| Campo de `Entry` | Regla |
|---|---|
| `studentId`, `name`, `enrollment` | Referencia y datos mostrados del alumno. |
| `firstRequest` | Primera solicitud: máximo 2 módulos. En general, máximo 4 por alumno. |
| `subjects` | Números de módulo (1–22), sin repetir. |
| `deposit` | Texto libre (referencia del depósito). |
| `payment` | Importe 0–1 000 000. Sugerido: **$101 MXN por examen** (`EXAM_PRICE`), respetando un importe escrito a mano. |
| `results` | Mapa módulo → `Pendiente` · `Aprobado` · `No aprobado` · `No presentado`. |

### `StudentDocument`

`id`, `studentId`, `name`, `kind`, `mime` (`application/pdf`, `image/jpeg`,
`image/png`), `createdAt`, `data` (base64, hasta 30 MB en el esquema) y `path`
(ruta en Cloud Storage; solo en la copia de la nube).

Catálogos (`domain.ts`):

- **22 módulos** de Preparatoria Abierta en `SUBJECTS` (se pueden editar en
  Configuración; el arreglo siempre tiene 22 elementos).
- **Tipos de documento** (`DOC_TYPES`): acta de nacimiento (original y
  fotocopia), certificado de secundaria, CURP y las tres fotografías.
  La identificación oficial solo es obligatoria con 18 años cumplidos (o si no
  hay CURP para calcular la edad): `docCheck` marca `optional`.
- **Tipos de foto** (`PHOTO_KINDS`): identificación oficial, fotografías
  infantiles 1 y 2, foto de identificación y fotografía genérica (`photoOf`
  elige la primera imagen si ninguna está marcada).

## Dónde vive cada cosa

| Lugar | Contenido | Notas |
|---|---|---|
| SQLite `%APPDATA%\mx.cepa.control-escolar\cepa.sqlite` | `app_state` (id=1, `payload` JSON), `previous_state` (id=1) | WAL + `synchronous=FULL`; el `save_state` guarda la instantánea anterior antes de reemplazar. Ruta accesible desde `storage_location`. |
| Firestore `cepa/principal` | `students`, `requests`, `deleted`, `settings`, `updatedAt`, `trash`, `conflicts`, `documentIndex[]`, `counts` | Respaldo. El `documentIndex` lista los archivos (`id`, `studentId`, `name`, `kind`, `mime`, `createdAt`, `path`, `size`, `ext`) sin su contenido. |
| Cloud Storage `documentos/{studentId}/{documentId}` | Foto/PDF del expediente | Reglas: solo usuarios autenticados. CORS configurado (`cors.json`). |
| IndexedDB `cepa-control-escolar-preview` (Dexie) | `snapshots` (id=1) | **Solo vista web de desarrollo**. La vista web publicada no guarda copia local. |
| `localStorage` | `cepa-cloud-status`, `cepa-cloud-index`, `cepa-cloud-enabled` (`0` apaga la nube), `cepa-terminal`, `cepa-actualizacion-automatica` | Estado de la sincronización y preferencias. |
| Respaldo JSON (manual) | `AppState` completo (o `CloudMeta`) | Configuración → Crear respaldo. **Sin cifrar**: guardar en lugar privado. |

> El identificador de la app (`mx.cepa.control-escolar`) fija la carpeta de
> datos. Cambiarlo implicaría migrar `cepa.sqlite`; no se hace al renombrar la
> aplicación.

## Formatos de exportación

- **Excel de solicitud** (`exports.ts` → `requestExcel`): plantilla oficial con
  fórmulas, logotipos, notas y firmas; matrícula y folios como texto para
  conservar ceros iniciales; una fila por alumno y sus módulos.
- **PDF de solicitud** (`requestPdf`): tamaño legal horizontal, con encabezado,
  totales, notas y líneas de firma; persona responsable y centro salen de
  `settings`.
- **Expediente PDF** (`dossierPdf`): portada + documentos del alumno.
- **Importación** (`importer.ts` → `importWorkbooks`): lee los Excel de trabajo
  de la oficina, propone alumnos/solicitudes y devuelve advertencias revisables;
  es repetible sin duplicar (lo cubre `src/domain.test.ts`).

## Reglas de la fusión (resumen)

1. Un campo vacío nunca pisa uno capturado.
2. Si dos equipos tienen valores distintos del mismo campo, gana el `updatedAt`
   más reciente y el perdedor se guarda en `conflicts` para decidir con un clic.
3. Las lápidas (`deleted`) ganan: lo borrado a propósito no resucita.
4. La papelera caduca a los 30 días (`TRASH_DAYS`) mediante `pruneState`.
5. Las filas de una solicitud se fusionan por `studentId`; `removed` manda sobre
   lo que se quitó a propósito.
6. `findDuplicates` solo avisa; no fusiona alumnos.

La lógica está en `src/merge.ts` y sus pruebas en `src/merge.test.ts` (17 casos)
y `src/domain.test.ts` (26 casos).
