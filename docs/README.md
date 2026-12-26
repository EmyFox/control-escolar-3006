# Documentación — Oficina 3006 · Control Escolar

Índice de la documentación técnica y operativa del sistema. El punto de entrada
del repositorio es [`../README.md`](../README.md).

| Documento | Para qué sirve |
|---|---|
| [`arquitectura.md`](arquitectura.md) | Cómo está construida la aplicación: capas, módulos, backend Rust, nube y actualizador |
| [`modelo-de-datos.md`](modelo-de-datos.md) | Qué se guarda y dónde: `AppState`, SQLite, Firestore, Cloud Storage e IndexedDB |
| [`datos-y-privacidad.md`](datos-y-privacidad.md) | Ciclo de vida de los datos personales: dónde viven, qué sale del equipo y cómo tratarlos |
| [`desarrollo.md`](desarrollo.md) | Puesta en marcha, comandos, pruebas, convenciones y cómo extender el código |
| [`operacion.md`](operacion.md) | Instalación en la oficina, respaldos, actualización automática y publicación de versiones |
| [`firebase.md`](firebase.md) | Proyecto de Firebase, reglas de seguridad, CORS y scripts de exportación |
| [`verificacion-ui.md`](verificacion-ui.md) | Registro de la revisión de interfaz de septiembre de 2026 (documento histórico) |
| [`../SECURITY.md`](../SECURITY.md) | Política de seguridad y privacidad (obligatoria) |
| [`../CHANGELOG.md`](../CHANGELOG.md) | Historial de versiones |

## Regla de oro

Nada de lo que está en `.gitignore` se publica: Excel reales, respaldos, PDF,
bases SQLite, `.env`, instaladores y llaves. Antes de cualquier commit:

```powershell
git status --ignored
```

Si un dato personal llegara a un commit, hay que avisar de inmediato para rotar
credenciales y limpiar el historial (ver `SECURITY.md`).
