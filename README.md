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

## Validaciones automatizadas

El flujo de GitHub Actions ejecuta Node.js 22 y comprueba:

- Sintaxis de los módulos JavaScript.
- Existencia de los recursos locales referenciados desde el HTML.
- Existencia de los módulos importados por la aplicación.
- Validez del manifiesto y dimensiones declaradas de los iconos PNG.
- Existencia de todos los archivos precargados por el Service Worker.
- Acceso al historial unificado desde la pantalla de inicio.
- Ajuste de vencimientos para febrero (años bisiestos y no bisiestos), meses de 30 días y diciembre.

Estas pruebas son verificaciones automatizadas de código y recursos. Todavía no equivalen a una prueba interactiva real del navegador: faltan comprobar visualmente la interfaz en computadora y celular, el comportamiento de IndexedDB en uso real y la operación sin conexión después de instalarla.

## Estado del desarrollo

Las funciones principales están incorporadas. Se agregó un historial unificado para consultar, filtrar, editar y eliminar gastos e ingresos. También se corrigió la generación retroactiva de pendientes recurrentes y la limpieza de caché del Service Worker.

GitHub Pages todavía no está habilitado. No se considera lista para uso cotidiano hasta completar la revisión interactiva y las pruebas de persistencia y modo sin conexión.
## Publicación

La aplicación se publicará mediante GitHub Pages una vez finalizadas las verificaciones.