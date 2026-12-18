# Mango Web

**Mango — Finanzas del hogar** es una aplicación web instalable (PWA) para registrar y consultar los ingresos, gastos y pagos recurrentes del hogar.

## Acceso

Aplicación publicada en GitHub Pages:

https://egarcia119.github.io/MangoWeb/

Se puede abrir desde un navegador y, en dispositivos compatibles, instalar o agregar a la pantalla de inicio.

## Alcance y privacidad

- Aplicación individual, sin cuentas ni inicio de sesión.
- Interfaz en español (Argentina), importes en pesos argentinos (ARS) y fechas DD/MM/AAAA.
- Los datos se guardan localmente en IndexedDB, en el navegador y dispositivo donde se utiliza Mango.
- No hay conexión con bancos, backend financiero ni sincronización automática.
- Mango no envía los movimientos a GitHub Pages. La publicación entrega únicamente los archivos de la aplicación.
- Después de la primera carga, el Service Worker permite abrir la aplicación sin conexión.

**Importante:** borrar los datos del navegador puede eliminar los movimientos. Cada dispositivo mantiene su propia base local; para trasladar información hay que exportar una copia JSON e importarla manualmente en el otro dispositivo. Se recomienda guardar copias periódicas fuera del teléfono o computadora.

## Funcionalidades

- Inicio con balance mensual, disponible, importes ocultos por defecto, pagos pendientes y últimos cinco movimientos.
- Registro, edición y eliminación confirmada de gastos e ingresos.
- Categorías ordenadas alfabéticamente y subcategorías para Obra.
- Historiales individuales y consulta unificada de movimientos, con filtros.
- Pagos recurrentes fijos o variables, vencimientos mensuales, activación y desactivación.
- Registro de pagos pendientes como gastos; los pendientes no se contabilizan hasta confirmar el pago.
- Resumen con evolución anual de ingresos y gastos, distribución mensual por categorías y detalle de Obra.
- Exportación de copia completa JSON y de movimientos CSV.
- Restauración de una copia JSON o incorporación de registros nuevos sin duplicar identificadores.

## Reglas de datos

La confirmación de un pago recurrente crea el gasto y actualiza el pendiente en una única transacción de IndexedDB. Editar o eliminar un gasto vinculado actualiza el pendiente asociado. Los pagos ya registrados se conservan al eliminar una configuración recurrente; los pendientes impagos de esa configuración se eliminan.

Los cambios en una configuración recurrente no alteran períodos anteriores. Los vencimientos respetan el día configurado y se ajustan al último día disponible en meses más cortos, sin modificar el día original.

La restauración reemplaza las cuatro colecciones locales (gastos, ingresos, recurrentes y pendientes). La incorporación agrega identificadores que todavía no existen y no sobrescribe los registros locales existentes.

## Tecnología

HTML, CSS y JavaScript nativos. IndexedDB para persistencia local y Service Worker para la caché de la PWA. No requiere servidor de aplicación, base de datos remota ni dependencias de ejecución.

## Validaciones automatizadas

GitHub Actions ejecuta Node.js 22 y comprueba:

- Sintaxis JavaScript y existencia de los recursos locales.
- Validez del manifiesto, dimensiones de iconos y archivos precargados por el Service Worker.
- Reglas de vencimientos para febrero (años bisiestos y no bisiestos), meses de 30 y 31 días.
- Operaciones IndexedDB: pago atómico, edición y eliminación de gastos vinculados, limpieza de recurrentes, conservación de pagos realizados, incorporación sin duplicados y restauración completa.
- Prueba de navegador con Chromium: navegación, formularios, historiales, movimientos, pagos recurrentes, resumen, exportación e importación JSON, exportación CSV, persistencia y apertura sin conexión.
- Capturas de escritorio y móvil como artefactos de la ejecución.

Las pruebas automatizadas no reemplazan la comprobación manual en dispositivos físicos ni garantizan compatibilidad idéntica en todas las versiones de iOS y Android.

## Desarrollo y publicación

El proyecto se mantiene en la rama `main` del repositorio:

https://github.com/egarcia119/MangoWeb

El workflow `.github/workflows/validate.yml` ejecuta las validaciones en cada actualización. El workflow `.github/workflows/deploy-pages.yml` publica automáticamente los cambios de `main` en GitHub Pages.

Para probar una versión recién publicada en una PWA instalada, cerrá Mango completamente y volvé a abrirlo si todavía aparece una versión anterior.
