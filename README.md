# Mango Web

Aplicación web instalable para llevar las finanzas personales del hogar.

## Enfoque

- Aplicación individual, sin cuentas ni inicio de sesión.
- Interfaz en español (Argentina), importes en ARS y fechas DD/MM/AAAA.
- Datos guardados localmente en el navegador mediante IndexedDB.
- Sin conexión con bancos, servidores de datos ni sincronización automática.
- PWA preparada para uso sin conexión después de la primera carga.
- Proyecto independiente de la aplicación Android Mango.

## Tecnología

HTML, CSS y JavaScript nativos. No requiere servidor de aplicación, base de datos remota ni dependencias de ejecución.

## Funcionalidades incorporadas

- Inicio con totales mensuales, disponible, pagos pendientes y últimos cinco movimientos.
- Registro de gastos e ingresos con sus categorías.
- Subcategorías de Obra.
- Historial con filtros por fecha y categoría, edición y eliminación confirmada.
- Gastos recurrentes fijos o variables, con vencimiento mensual y confirmación de pago.
- Resumen mensual por categorías y desglose de Obra.
- Importación y exportación JSON, con restauración o incorporación sin duplicar IDs.
- Exportación CSV con separador compatible con Excel.
- Importes ocultos por defecto mediante un control de visibilidad.

## Reglas de datos

Los pagos pendientes no se contabilizan como gastos hasta que se confirma el pago. La confirmación crea el movimiento y actualiza el pendiente en una única transacción local. Los cambios en configuraciones recurrentes no alteran períodos ya generados.

Los vencimientos conservan el día configurado. En meses más cortos se ajustan al último día disponible de ese mes, sin modificar la configuración original.

## Datos y respaldos

Los registros permanecen en el navegador y dispositivo donde se crean. Borrar los datos del navegador puede eliminarlos; exportá copias JSON periódicas y guardalas fuera del dispositivo. Cada dispositivo mantiene su propia base local. Para trasladar información, exportá una copia e importala manualmente en el otro dispositivo.

## Estado del desarrollo

La estructura y las funcionalidades principales están incorporadas en el repositorio. Las comprobaciones automatizadas de sintaxis, manifiesto, operaciones IndexedDB, restauración, incorporación sin duplicados y vencimientos de fin de mes están pasando en GitHub Actions. Todavía falta la revisión visual e interactiva en navegador y celular. GitHub Pages y la instalación se habilitarán después de esa revisión.

## Publicación

La aplicación se publicará mediante GitHub Pages una vez finalizadas las verificaciones.