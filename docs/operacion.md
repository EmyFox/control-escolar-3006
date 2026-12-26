# Operación

Guía para quien usa, respalda o publica el sistema de la **Oficina 3006**
(Preparatoria Abierta, Tuxpan, Veracruz). La app está pensada para trabajar
**sin internet**; Firebase es solo el respaldo.

## Instalación en la oficina

1. Consigue el instalador `OFICINA-3006-Control-Escolar-Instalador.exe` (se
   reparte por los canales internos o desde **Releases**; los instaladores no se
   guardan en el repositorio).
2. Instálalo en la computadora de la oficina. Requiere WebView2; el instalador
   NSIS lo verifica. Si venías de «CEPA Control Escolar», desinstala esa versión
   desde Configuración de Windows: **los datos no se pierden** (viven en
   `%APPDATA%\mx.cepa.control-escolar\`).
3. Abre la app y revisa **Configuración → Datos predeterminados**: centro
   (`CENTRO DE SERVICIOS 3006 TUXPAN` por defecto), sede habitual y nombre de la
   persona responsable (se imprime en Excel y PDF).
4. Crea el primer respaldo desde **Configuración → Crear respaldo** y guárdalo
   en un lugar privado.

El identificador interno `mx.cepa.control-escolar` **no cambia** al renombrar la
aplicación ni el repositorio: es la ruta de datos de la oficina.

## Uso diario (resumen)

- **Alumnos y expedientes:** alta con matrícula, CURP, teléfono, sede y notas;
  inscripción sin matrícula; foto; documentos JPG/PNG/PDF con expediente PDF.
- **Escáner:** adquisición directa por WIA (Epson L3250/L3251 verificado), modo
  automático documento por documento o adjunto manual.
- **Solicitudes por etapa/sede:** captura estilo Excel, folio por alumno, recibo,
  tarifa de **$101 por examen** (se respeta el importe escrito a mano), estados
  Borrador / Solicitada / Cerrada y resultados por módulo.
- **Exportación:** Excel con fórmulas (matrícula y folios como texto) y PDF
  horizontal tamaño legal con logos, notas y firmas. Requisitos al exportar:
  centro, sede y al menos un módulo por alumno.
- **Duplicados:** la app avisa por CURP, matrícula o nombre; no une registros por
  su cuenta.
- **Papelera:** lo borrado se guarda 30 días y se puede restaurar desde
  Configuración.
- **Accesibilidad:** letra grande, alto contraste, controles de 48 px y foco
  visible.

## Respaldo y recuperación

| Medio | Cómo | Notas |
|---|---|---|
| SQLite local | `%APPDATA%\mx.cepa.control-escolar\cepa.sqlite` | WAL. Para copiarlo a mano, cierra la app y no borres `-wal`/`-shm`. La app guarda la instantánea anterior (`previous_state`) y permite **Recuperar versión anterior** desde Configuración. |
| Respaldo JSON | Configuración → **Crear respaldo** | Contiene **datos personales sin cifrar**; guárdalo en un lugar privado. También sirve para restaurar desde Configuración. |
| Nube (Firebase) | Automático mientras la app está abierta | Firestore `cepa/principal` + Storage `documentos/…`. Si falla la red, reintenta cada 2 minutos y muestra el estado en la barra lateral. La fusión nunca pisa datos capturados. |
| Exportación/pull manual | `node --env-file=.env scripts/export-firebase.mjs estado · subir · bajar` | Ver [`firebase.md`](firebase.md). |

**Qué pasa si…**

- **No hay internet:** la app funciona igual; el respaldo se pone al día al
  volver la conexión.
- **Dos computadoras capturan a la vez:** la subida es una transacción que lee,
  fusiona y escribe; los valores distintos quedan en **Datos borrados y
  conflictos** para elegir con un clic.
- **Se borra algo por error:** Configuración → Papelera (30 días) o Recuperar
  versión anterior.
- **La app no arranca en otro equipo:** revisa que el respaldo haya subido; en un
  equipo vacío la nube se descarga y fusiona al abrir.

## Actualización automática

- La app instalada consulta `https://oficina-3006.web.app/updates/latest.json`
  (Firebase Hosting) y aplica la versión nueva firmada; el usuario no descarga
  nada a mano. Se puede desactivar el arranque automático desde Configuración →
  Actualizaciones; ahí mismo hay un botón de búsqueda manual.
- Solo se actualiza la instalación hecha con el instalador NSIS. El ejecutable
  portable se reemplaza a mano.
- La firma se verifica contra la clave pública de `src-tauri/tauri.conf.json`
  (`plugins.updater.pubkey`).

## Publicar una versión nueva

> **Publicar es una acción externa:** `firebase deploy` sobrescribe el sitio
> público `oficina-3006.web.app`. Solicita autorización explícita antes.

1. **Sube la versión en los tres archivos** (deben coincidir):
   `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`.
2. Actualiza `CHANGELOG.md`.
3. Compila, firma y arma el manifiesto:
   ```powershell
   npm run release -- "Qué cambió en esta versión"
   ```
   El script compila, firma el instalador NSIS, copia el instalador y el
   ejecutable portable a `ENTREGA/`, archiva el paquete y su firma en
   `releases/<versión>/` y escribe `dist/updates/latest.json`.
4. Crea el tag y súbelo:
   ```powershell
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```
5. Publica el sitio de actualizaciones:
   ```powershell
   firebase deploy --only hosting
   ```
6. **Verifica** (obligatorio):
   ```powershell
   Invoke-WebRequest "https://oficina-3006.web.app/updates/latest.json" -UseBasicParsing
   Invoke-WebRequest "https://oficina-3006.web.app/updates/cepa-control-escolar_<versión>_x64-setup.exe" -OutFile "$env:TEMP\prod.exe" -UseBasicParsing
   (Get-FileHash "$env:TEMP\prod.exe").Hash
   (Get-FileHash "releases\<versión>\cepa-control-escolar_<versión>_x64-setup.exe").Hash
   ```
   Deben responder 200 con `Cache-Control: no-cache`, la versión nueva, la firma
   y el hash **idéntico** al instalador archivado. Comparar solo la firma no
   basta: si el manifiesto apunta a un paquete viejo, la app entra en un bucle
   de actualización.

**Reglas críticas**

- **Nunca publiques con `npm run build` + `firebase deploy`**: `npm run build`
  borra `dist/updates/` y las apps instaladas dejan de encontrar actualizaciones.
- La **llave privada de firma** (`%USERPROFILE%\.tauri\cepa.key`) es
  irremplazable y vive fuera del repositorio. Respáldala en privado; si se
  pierde, ningún equipo instalado podrá actualizarse.
- El **sitio de actualizaciones** (`oficina-3006.web.app`) no cambia aunque el
  repositorio o la app se renombren.

## Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| «Respaldo en la nube sin configurar: faltan …» | No hay `.env` o está incompleto | Copiar `.env.example` a `.env` y colocar credenciales; en la app instalada, avisar a quien la configuró. |
| «La nube no respondió en 20 segundos» | Sin red, firewall o Firebase caído | La app sigue en local; se reintenta sola cada 2 minutos. |
| La app no encuentra escáner | Escáner apagado, sin controlador WIA o sin permisos | Revisar en Windows que el escáner aparezca en «Dispositivos e impresoras»; usar adjunto manual como alternativa. |
| La actualización no aparece | Se está usando el ejecutable portable o el sitio no se desplegó | Instalar la versión NSIS; verificar `latest.json` y el hash del instalador. |
| El login web dice «acceso no activado» | Falta activar Authentication (Correo/contraseña) | Ver [`firebase.md`](firebase.md). |
| Se perdió un dato | Borrado accidental o conflicto | Papelera (30 días), recuperar versión anterior o revisar Conflictos. |
