# Firebase (terminal privada OFICINA 3006)

**Ya está configurado y publicado.** No hay que hacer nada más para que
funcione; esta guía queda como referencia y respaldo.

## Lo que ya quedó hecho

- Reglas de **Firestore** publicadas (solo la colección `cepa`).
- Reglas de **Cloud Storage** publicadas (solo la carpeta `documentos`).
- **CORS** del bucket configurado para que la app de escritorio y la vista
  local puedan subir y bajar archivos.
- La app trae el SDK de Firebase y lo carga solo cuando se usa la nube.

Los archivos de configuración viven en la raíz del proyecto:
`firebase.json`, `firestore.rules`, `storage.rules` y `cors.json`.

## Si algún día hay que volver a publicarlas

```powershell
npx firebase-tools deploy --only firestore:rules --project oficina-3006
npx firebase-tools deploy --only storage --project oficina-3006
gcloud storage buckets update gs://oficina-3006.firebasestorage.app --cors-file=cors.json --project=oficina-3006
```

## Cómo se comporta

- **Esta computadora manda.** Lo que capturas se guarda local y se sube solo a
  la nube (con unos segundos de retraso) como respaldo.
- **Al abrir:** si la terminal está vacía y la nube tiene datos, se descargan
  solos. Si la terminal tiene datos, se conservan y se refresca el respaldo.
- **Sin internet** la app trabaja normal; el respaldo se pone al día al guardar.
- En Configuración → **Respaldo en la nube** puedes subir, traer, probar la
  conexión y apagar el respaldo automático.

## Datos que se guardan

- **Firestore** → documento `cepa/principal`: alumnos, solicitudes, ajustes e
  índice de documentos (sin archivos, por eso es ligero).
- **Cloud Storage** → carpeta `documentos/{alumno}/{archivo}`: fotos y PDF.

## Exportar datos desde la terminal

Con un respaldo JSON hecho desde la app (Configuración → Crear respaldo):

```powershell
Copy-Item .env.example .env   # una sola vez: coloca tus credenciales en .env (no se publica)
node --env-file=.env scripts/export-firebase.mjs subir respaldo.json   # terminal -> nube
node --env-file=.env scripts/export-firebase.mjs bajar respaldo.json   # nube -> terminal
node --env-file=.env scripts/export-firebase.mjs estado                # ver qué hay en la nube
```

## Aviso de seguridad

Las reglas exigen **usuarios autenticados** (`request.auth != null`): antes de
publicarlas, activa **Authentication** en la consola de Firebase y crea las
cuentas del personal de la oficina. Las credenciales del proyecto viven en el
archivo local `.env` (ver `.env.example`) y **nunca se publican en Git**.

Si vienes de las reglas abiertas anteriores (`if true`), publica estas reglas
cuanto antes y revisa en la consola quién tiene acceso al proyecto: con reglas
abiertas, cualquiera que conozca el proyecto podía leer y escribir el respaldo.

