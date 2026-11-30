# Mango Web

Aplicación web instalable para llevar las finanzas personales del hogar.

## Enfoque

- Aplicación individual, sin cuentas ni inicio de sesión.
- Interfaz en español (Argentina), importes en ARS y fechas DD/MM/AAAA.
- Datos guardados localmente en el navegador mediante IndexedDB.
- Sin conexión con bancos, servicios externos de almacenamiento ni sincronización automática.
- PWA preparada para uso sin conexión después de la primera carga.
- Proyecto independiente de la aplicación Android Mango.

## Tecnología

HTML, CSS y JavaScript nativos. No requiere servidor de aplicación ni base de datos remota.

## Estado del desarrollo

La primera base incluye navegación, diseño visual inicial, formularios para registrar gastos e ingresos y almacenamiento local. Las secciones de pagos recurrentes y resumen todavía son espacios de trabajo pendientes.

Próximas etapas: historial con edición y eliminación, pagos recurrentes, análisis mensual por categorías, importación y exportación de datos, pruebas y publicación.

## Datos y respaldos

Los registros permanecen en el navegador y dispositivo donde se crean. Borrar los datos del navegador puede eliminarlos; por eso, antes de utilizar la aplicación con información real se incorporarán herramientas para exportar y restaurar respaldos.

## Publicación

La publicación en GitHub Pages se configurará después de las pruebas funcionales.