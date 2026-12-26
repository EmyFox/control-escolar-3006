# Revisión de interfaz — 16 de septiembre de 2026

Objetivo principal: escritorio de 1366 × 768; comprobación adicional en 1280 × 720 y 1024 × 640 (ventana reducida / escalado).

## Cambios

- Distribución, tamaños, contraste y espaciado unificados en `src/ui-polish.css`, después de los estilos existentes.
- Resumen completo en HD, navegación legible y ventana inicial de 1280 × 680.
- Encabezados y acciones adaptables; nombres largos y datos del expediente sin desbordamiento de la página.
- Tabla de captura compacta con desplazamiento interno cuando hace falta; importes y controles legibles.
- Sugerencias debajo del buscador, altura limitada y desplazamiento propio.
- Formularios con texto de 16 px, nombre a todo el ancho y acciones de modal accesibles mediante desplazamiento.
- Estados sin coincidencias en las búsquedas; estados de solicitud renderizados como texto real, sin sustituir cualquier insignia ámbar por “Provisional”.
- Correcciones de notas, etiquetas, instrucciones de identificación y dimensiones de cámaras.

## Verificación

- 24 pruebas unitarias de dominio, importación y exportación aprobadas.
- 8 pruebas Playwright aprobadas: tres recorridos visuales y cinco flujos funcionales.
- Capturas y comprobaciones de desbordamiento en resumen, alumnos, solicitudes, editor, sugerencias, etapa, expediente, documentos, historial, avance, notas, configuración e identificación por foto.
- Alta, persistencia, exportación PDF/Excel, documentos, restauración y protección del historial comprobadas con datos sintéticos y nube desactivada.
- Cámaras: se verifica la distribución con un servidor simulado; no se acredita la disponibilidad del servicio real.
- No se ejecutan adquisiciones del escáner ni reconocimiento facial real en estas pruebas visuales.

Capturas: `local-data/qa/hd-*.png`. Copia de los archivos originales editados: `local-data/ui-before/`.

La comprobación visual automatizada se realiza en Chrome. No implica ausencia absoluta de errores ni sustituye una prueba de periféricos en la aplicación instalada.

## Entrega

Compilación final de producción y empaquetado Tauri/NSIS completados correctamente. Ejecutable e instalador actualizados en `ENTREGA/`; copias anteriores conservadas en `local-data/ui-before/ENTREGA/`. No se ha ejecutado el instalador ni abierto la base de datos real como parte de esta revisión.
