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

El flujo de GitHub Actions está configurado para ejecutar Node.js 22 y comprobar:

- Sintaxis de los módulos JavaScript.
- Existencia de los recursos locales referenciados desde el HTML y los módulos importados.
- Validez del manifiesto, dimensiones de los iconos PNG y recursos precargados por el Service Worker.
- Ajuste de vencimientos en febrero (años bisiestos y no bisiestos), meses de 30 días y diciembre.
- Pruebas con Chromium de navegación, alta de gastos e ingresos, historial unificado, edición, pagos recurrentes, resumen mensual, exportación JSON, persistencia al recargar y navegación sin conexión.
- Capturas de la pantalla inicial en escritorio y celular, guardadas como artefacto de la ejecución.

El flujo de navegador automatizado también comprueba la exportación JSON, la incorporación sin duplicados, la exportación CSV (incluido el escape de comillas) y la restauración completa de una copia. Las capturas de escritorio y celular se guardan como artefacto de cada ejecución. Las pruebas no sustituyen una comprobación en dispositivos físicos ni una revisión de compatibilidad específica de iOS y Android.

## Estado del desarrollo

Las funciones principales están incorporadas. Se agregó un historial unificado para consultar, filtrar, editar y eliminar gastos e ingresos. También se corrigió la generación de pendientes recurrentes para períodos anteriores a su activación y la limpieza de caché del Service Worker para que solo afecte cachés de Mango.

GitHub Pages todavía no está habilitado. No se considera lista para uso cotidiano hasta verificar el resultado de las pruebas, revisar las capturas y completar los casos manuales pendientes.
## Publicación

El sitio se sirve con GitHub Pages desde la raíz del repositorio. El workflow `.github/workflows/deploy-pages.yml` publica automáticamente cada actualización de la rama `main`.

URL pública: https://egarcia119.github.io/MangoWeb/

Para usarla, abrí la URL en el navegador. En dispositivos compatibles, usá la opción del navegador para instalar o agregar Mango a la pantalla de inicio. La primera apertura requiere conexión; luego el Service Worker conserva los recursos de la aplicación para el uso sin conexión.

Los movimientos y respaldos siguen siendo locales al navegador/dispositivo. Publicar la aplicación no habilita sincronización entre dispositivos ni envía información financiera a GitHub Pages.