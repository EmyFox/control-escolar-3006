# Política de seguridad y privacidad

Sistema de la **Oficina 3006 de Preparatoria Abierta, Tuxpan, Veracruz**. Maneja
datos personales del alumnado (nombres, matrículas, CURP, teléfonos, documentos).
Estas reglas son obligatorias para cualquiera que trabaje con este repositorio.

## Lo que NUNCA se publica en Git

`.gitignore` excluye automáticamente:

- **Excel de trabajo** (`*.xlsx`): contienen nombres, matrículas y folios reales.
- **Respaldos** (`CEPA-*.json`, `*RESPALDO*.json`): contienen la base completa.
- **Credenciales** (`.env`, `*.key`): Firebase y llave de firma del actualizador.
- **Binarios** (`ENTREGA/`, `releases/`, `*.exe`, `*.sig`): instaladores y firmas.
- **PDF, SQLite y cachés locales** (`*.pdf`, `*.sqlite*`, `local-data/`, `.firebase/`).

Antes de cada `push`, verifica con `git status` que solo haya código y
documentación. Si un dato personal se publica por accidente, avisa de inmediato
para rotar credenciales y limpiar el historial.

## Nube (Firebase, solo respaldo)

- Las reglas (`firestore.rules`, `storage.rules`) exigen **usuario autenticado**
  (`request.auth != null`). Activa Authentication en la consola y crea una cuenta
  por integrante del personal; nadie comparte cuentas.
- Las credenciales del proyecto viven **solo** en el archivo local `.env`
  (plantilla en `.env.example`). No las pegues en chats, correos ni issues.
- La **llave privada de firma** del actualizador (`%USERPROFILE%\.tauri\cepa.key`)
  es irremplazable y vive fuera del repositorio. Si se pierde, ningún equipo
  instalado volverá a actualizarse. Respalda en privado; la pública está en
  `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).

## Operación en la oficina

- Los respaldos JSON **no están cifrados**: guárdalos en ubicación privada.
- Para copiar `cepa.sqlite` a mano, cierra primero la aplicación y no borres los
  archivos WAL mientras esté abierta.
- No publiques la vista web en un sitio abierto: la app es de escritorio y la
  nube es solo respaldo de la terminal autorizada.

## Reportar un problema de seguridad

No abras issues públicos con datos personales ni credenciales. Repórtalo por el
canal interno de la oficina indicando: qué se expuso, dónde y cuándo.
