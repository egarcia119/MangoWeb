import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const baseUrl = process.env.MANGO_TEST_URL || "http://127.0.0.1:4173/";
mkdirSync("artifacts", { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

async function currentDate() {
  return page.evaluate(() => {
    const date = new Date();
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  });
}

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "¿Cómo viene el bolsillo?" }).waitFor();
  assert.equal((await page.locator(".eyebrow").textContent()).trim(), "Con la plata en orden");
  assert.equal(await page.locator(".eyebrow").evaluate(element => getComputedStyle(element).textTransform), "uppercase");
  assert.equal((await page.locator(".subtitle").textContent()).trim(), "Un vistazo al balance del mes.");
  assert.equal(await page.locator(".amount-toggle svg").count(), 1);
  assert.equal(await page.locator(".amount-toggle").getAttribute("aria-label"), "Mostrar importes");
  assert.equal(
    (await page.locator(".month-display").textContent()).trim(),
    await page.locator("#month-picker").evaluate(input => {
      const [year, month] = input.value.split("-").map(Number);
      const label = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
      return label.charAt(0).toLocaleUpperCase("es-AR") + label.slice(1);
    })
  );
  await page.screenshot({ path: "artifacts/mango-desktop.png", fullPage: true });

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await mobilePage.getByRole("heading", { name: "¿Cómo viene el bolsillo?" }).waitFor();
  await mobilePage.screenshot({ path: "artifacts/mango-mobile.png", fullPage: true });
  await mobileContext.close();

  assert.equal((await page.locator(".metric-value").first().textContent()).trim(), "••••••");
  await page.getByRole("button", { name: "Mostrar importes" }).click();
  await page.waitForFunction(() => {
    const value = document.querySelector(".metric-value")?.textContent?.trim();
    return Boolean(value && value !== "••••••");
  });
  await page.getByRole("button", { name: "Ocultar importes" }).click();
  await page.waitForFunction(() => document.querySelector(".metric-value")?.textContent?.trim() === "••••••");

  const date = await currentDate();

  // Registrar un ingreso.
  await page.getByRole("button", { name: "Ingresos" }).click();
  await page.getByRole("heading", { name: "Ingresos", level: 1 }).waitFor();
  assert.equal(await page.locator("details.collapsible-panel[open]").count(), 0);
  assert.match(await page.locator("details.collapsible-panel summary").innerText(), /Historial de ingresos/);
  assert.equal(await page.locator("#movement-form").count(), 0);
  await page.getByRole("button", { name: "+ Nuevo ingreso" }).click();
  await page.locator("#movement-form").waitFor();
  assert.equal((await page.locator(".subtitle").textContent()).trim(), "Anotá y consultá el dinero que entra.");
  const incomeCategories = await page.locator('#movement-form [name="categoria"] option').evaluateAll(options => options.slice(1).map(option => option.value));
  assert.deepEqual(incomeCategories, ["Sueldo", "Trabajo independiente", "Otros"]);
  await page.locator('#movement-form [name="fecha"]').fill(date);
  await page.locator('#movement-form [name="importe"]').fill("250000");
  await page.locator('#movement-form [name="categoria"]').selectOption("Sueldo");
  await page.locator('#movement-form [name="descripcion"]').fill("Ingreso de prueba");
  await page.getByRole("button", { name: "Anotar ingreso" }).click();
  await page.locator("details.collapsible-panel summary").filter({ hasText: "Historial de ingresos" }).click();
  await page.getByText("Ingreso de prueba", { exact: true }).waitFor();

  // Registrar un gasto de Obra y exigir su subcategoría.
  await page.getByRole("button", { name: "Gastos" }).click();
  await page.getByRole("heading", { name: "Gastos", level: 1 }).waitFor();
  assert.equal(await page.locator("details.collapsible-panel[open]").count(), 0);
  assert.match(await page.locator("details.collapsible-panel summary").innerText(), /Historial de gastos/);
  assert.equal(await page.locator("#movement-form").count(), 0);
  await page.getByRole("button", { name: "+ Nuevo gasto" }).click();
  await page.locator("#movement-form").waitFor();
  const expenseCategories = await page.locator('#movement-form [name="categoria"] option').evaluateAll(options => options.slice(1).map(option => option.value));
  assert.deepEqual(expenseCategories, ["Actividades", "Hogar", "Obra", "Ocio", "Ropa", "Salud", "Servicios", "Transporte", "Víveres", "Otros"]);
  await page.locator('#movement-form [name="fecha"]').fill(date);
  await page.locator('#movement-form [name="importe"]').fill("12500.50");
  await page.locator('#movement-form [name="categoria"]').selectOption("Obra");
  const workSubcategories = await page.locator('#movement-form [name="subcategoria"] option').evaluateAll(options => options.slice(1).map(option => option.value));
  assert.deepEqual(workSubcategories, ["Albañil", "Conducción técnica", "Corralón", "Impuesto", "Instalación", "Otra", "Parquización"]);
  await page.locator('#movement-form [name="subcategoria"]').selectOption("Corralón");
  await page.locator('#movement-form [name="descripcion"]').fill("Materiales de prueba");
  await page.getByRole("button", { name: "Anotar gasto" }).click();
  await page.waitForTimeout(600);
  await page.locator("details.collapsible-panel summary").filter({ hasText: "Historial de gastos" }).click();
  const expenseSaved = await page.getByText("Materiales de prueba", { exact: true }).count();
  if (!expenseSaved) {
    const debug = await page.evaluate(() => ({
      screenText: document.querySelector("#screen")?.innerText || "",
      toastText: document.querySelector("#toast")?.textContent || "",
      fields: {
        date: document.querySelector('#movement-form [name="fecha"]')?.value,
        amount: document.querySelector('#movement-form [name="importe"]')?.value,
        category: document.querySelector('#movement-form [name="categoria"]')?.value,
        subcategory: document.querySelector('#movement-form [name="subcategoria"]')?.value,
        subcategoryRequired: document.querySelector('#movement-form [name="subcategoria"]')?.required,
        subcategoryHidden: document.querySelector("[data-subcategory-field]")?.hidden
      }
    }));
    console.log("Expense submission diagnostic:", JSON.stringify(debug));
    await page.screenshot({ path: "artifacts/mango-expense-diagnostic.png", fullPage: true });
    throw new Error("El gasto de prueba no apareció después de guardar.");
  }

  // El acceso desde Inicio debe mostrar ingresos y gastos juntos.
  await page.getByRole("button", { name: "Inicio" }).click();
  await page.getByRole("heading", { name: "¿Cómo viene el bolsillo?", level: 1 }).waitFor();
  await page.getByRole("button", { name: "Ver todos" }).click();
  await page.getByRole("heading", { name: "Todos los movimientos" }).waitFor();
  assert.equal(await page.locator(".bottom-nav .is-active").count(), 0);
  assert.equal(await page.locator('[data-view="gastos"]').getAttribute("aria-current"), null);
  assert.equal(await page.getByText("Ingreso de prueba", { exact: true }).count(), 1);
  assert.equal(await page.getByText("Materiales de prueba", { exact: true }).count(), 1);

  // Filtrar y editar dentro del historial unificado.
  await page.locator('#all-history-filter [name="tipo"]').selectOption("ingreso");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await page.getByText("Materiales de prueba", { exact: true }).waitFor({ state: "detached" });
  const incomeRow = page.locator(".movement-row").filter({ hasText: "Ingreso de prueba" });
  await incomeRow.getByRole("button", { name: "Editar" }).click();
  await page.locator('#edit-movement-form [name="descripcion"]').fill("Ingreso de prueba editado");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByText("Ingreso de prueba editado", { exact: true }).waitFor();

  page.once("dialog", dialog => dialog.accept());
  const editedIncomeRow = page.locator(".movement-row").filter({ hasText: "Ingreso de prueba editado" });
  await editedIncomeRow.getByRole("button", { name: "Eliminar" }).click();
  await page.getByText("Ingreso de prueba editado", { exact: true }).waitFor({ state: "detached" });

  // Crear y pagar un gasto recurrente fijo.
  await page.getByRole("button", { name: "Recurrentes" }).click();
  await page.getByRole("heading", { name: "Pagos recurrentes", level: 1 }).waitFor();
  assert.equal(await page.locator("#recurrent-form").count(), 0);
  assert.equal(await page.locator("details.collapsible-panel[open]").count(), 0);
  await page.getByRole("button", { name: "+ Nuevo recurrente" }).click();
  await page.locator("#recurrent-form").waitFor();
  assert.match((await page.locator("#recurrent-month").evaluate(input => input.previousElementSibling?.textContent || input.parentElement.querySelector(".month-display")?.textContent || "")).trim(), /^(Ene|Feb|Mar|Abr|May|Jun|Jul|Ago|Sep|Oct|Nov|Dic) \d{4}$/);
  await page.locator('#recurrent-form [name="nombre"]').fill("Internet de prueba");
  await page.locator('#recurrent-form [name="tipoImporte"]').selectOption("fijo");
  await page.locator('#recurrent-form [name="importe"]').fill("15000");
  await page.locator('#recurrent-form [name="diaVencimiento"]').fill("31");
  await page.locator('#recurrent-form [name="categoria"]').selectOption("Servicios");
  await page.getByRole("button", { name: "Agregar recurrente" }).click();
  await page.waitForTimeout(600);
  const recurrentSaved = await page.getByText("Internet de prueba", { exact: true }).count();
  if (!recurrentSaved) {
    const debug = await page.evaluate(() => ({
      screenText: document.querySelector("#screen")?.innerText || "",
      toastText: document.querySelector("#toast")?.textContent || "",
      fields: {
        name: document.querySelector('#recurrent-form [name="nombre"]')?.value,
        type: document.querySelector('#recurrent-form [name="tipoImporte"]')?.value,
        amount: document.querySelector('#recurrent-form [name="importe"]')?.value,
        amountRequired: document.querySelector('#recurrent-form [name="importe"]')?.required,
        dueDay: document.querySelector('#recurrent-form [name="diaVencimiento"]')?.value,
        category: document.querySelector('#recurrent-form [name="categoria"]')?.value
      }
    }));
    console.log("Recurrent submission diagnostic:", JSON.stringify(debug));
    await page.screenshot({ path: "artifacts/mango-recurrent-diagnostic.png", fullPage: true });
    throw new Error("El gasto recurrente no apareció después de guardar.");
  }
  await page.locator(".collapsible-panel").first().locator("summary").click();
  await page.getByRole("button", { name: "Registrar pago" }).click();
  await page.locator('#pending-payment-form [name="importe"]').fill("15400");
  await page.locator('#pending-payment-form [name="fecha"]').fill(date);
  await page.getByRole("button", { name: "Confirmar pago" }).click();
  await page.locator(".collapsible-panel").first().locator("summary").click();
  await page.locator(".movement-meta").filter({ hasText: "Pagado" }).waitFor();

  // Resumen, respaldo y persistencia tras recargar.
  await page.getByRole("button", { name: "Resumen" }).click();
  await page.getByRole("heading", { name: "Resumen mensual", level: 1 }).waitFor();
  await page.getByRole("heading", { name: "Resumen mensual" }).waitFor();
  assert.match((await page.locator("#summary-month").evaluate(input => input.parentElement.querySelector(".month-display")?.textContent || "")).trim(), /^(Ene|Feb|Mar|Abr|May|Jun|Jul|Ago|Sep|Oct|Nov|Dic) \d{4}$/);
  await page.locator(".annual-chart").waitFor();
  await page.locator(".donut-chart").waitFor();
  assert.equal(await page.getByRole("heading", { name: "Ingresos por categoría" }).count(), 0);
  await page.getByRole("button", { name: "Configuración y respaldos" }).click();
  await page.getByRole("heading", { name: "Configuración y respaldos", level: 1 }).waitFor();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar copia JSON" }).click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^mango-respaldo-.*\.json$/);
  await download.saveAs("artifacts/mango-respaldo-prueba.json");
  const exportedBackup = JSON.parse(readFileSync("artifacts/mango-respaldo-prueba.json", "utf8"));
  assert.equal(exportedBackup.format, "mango-backup");
  assert.equal(exportedBackup.version, 1);
  for (const store of ["gastos", "ingresos", "recurrentes", "pendientes"]) {
    assert.ok(Array.isArray(exportedBackup.stores[store]), `El respaldo debe incluir la lista ${store}.`);
  }

  // Incorporar registros nuevos en las cuatro tablas y omitir IDs ya existentes.
  const mergeBackup = structuredClone(exportedBackup);
  assert.ok(mergeBackup.stores.gastos.length > 0, "El respaldo de prueba debe contener al menos un gasto.");
  mergeBackup.stores.gastos[0].descripcion = "Este registro existente no debe sobrescribirse";
  const period = date.slice(0, 7);
  const createdAt = new Date().toISOString();
  mergeBackup.stores.gastos.push({
    id: "merge-expense-test",
    fecha: date,
    importe: 4567.89,
    categoria: "Víveres",
    subcategoria: "",
    descripcion: 'Importado, "extra"; lote',
    creadoEn: createdAt
  });
  mergeBackup.stores.ingresos.push({
    id: "merge-income-test",
    fecha: date,
    importe: 98000,
    categoria: "Otros",
    subcategoria: "",
    descripcion: "Ingreso incorporado",
    creadoEn: createdAt
  });
  mergeBackup.stores.recurrentes.push({
    id: "merge-recurrent-test",
    nombre: "Expensa importada",
    tipoImporte: "fijo",
    importe: 42000,
    diaVencimiento: 15,
    categoria: "Servicios",
    subcategoria: "",
    descripcion: "",
    activo: true,
    activoDesde: period,
    creadoEn: createdAt
  });
  mergeBackup.stores.pendientes.push({
    id: `merge-recurrent-test::${period}`,
    recurrenteId: "merge-recurrent-test",
    periodo: period,
    nombre: "Expensa importada",
    categoria: "Servicios",
    subcategoria: "",
    descripcion: "",
    tipoImporte: "fijo",
    importe: 42000,
    importePrevisto: 42000,
    vencimiento: date,
    estado: "pendiente",
    creadoEn: createdAt
  });

  const mergeFile = {
    name: "mango-incorporar-prueba.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(mergeBackup))
  };
  const importFile = page.locator('#backup-import-form [name="archivo"]');
  await importFile.setInputFiles(mergeFile);
  await page.locator('#backup-import-form [name="modo"]').selectOption("merge");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Procesar copia" }).click();
  await page.getByText("Incorporación finalizada: 4 registros nuevos.", { exact: true }).waitFor();

  // Repetir la incorporación no debe crear duplicados ni sobrescribir el registro existente.
  await importFile.setInputFiles(mergeFile);
  await page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Procesar copia" }).click();
  await page.getByText("Incorporación finalizada: 0 registros nuevos.", { exact: true }).waitFor();

  // El CSV debe conservar BOM, separadores y escape de comillas.
  const csvDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar movimientos CSV" }).click();
  const csvDownload = await csvDownloadPromise;
  assert.match(csvDownload.suggestedFilename(), /^mango-movimientos-.*\.csv$/);
  await csvDownload.saveAs("artifacts/mango-movimientos-prueba.csv");
  const csv = readFileSync("artifacts/mango-movimientos-prueba.csv", "utf8");
  assert.ok(csv.startsWith("\uFEFF"), "El CSV debe incluir BOM para compatibilidad con Excel.");
  assert.ok(csv.includes('"Tipo";"Fecha";"Importe";"Categoría";"Subcategoría";"Descripción"'));
  assert.ok(csv.includes('"Importado, ""extra""; lote"'), "El CSV debe escapar comillas y conservar separadores dentro de campos.");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "¿Cómo viene el bolsillo?" }).waitFor();
  await page.getByText("Internet de prueba", { exact: true }).waitFor();

  // Verificar el controlador del Service Worker y la navegación sin conexión.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "¿Cómo viene el bolsillo?" }).waitFor();
  await page.getByRole("button", { name: "Gastos" }).click();
  await page.getByRole("heading", { name: "Gastos", exact: true, level: 1 }).waitFor();
  await context.setOffline(false);

  // Restaurar una copia reemplaza todas las colecciones de datos locales.
  await page.getByRole("button", { name: "Configuración y respaldos" }).click();
  await page.getByRole("heading", { name: "Configuración y respaldos", level: 1 }).waitFor();
  const restoreBackup = {
    format: "mango-backup",
    version: 1,
    generatedAt: new Date().toISOString(),
    stores: {
      gastos: [{
        id: "restore-expense-test",
        fecha: date,
        importe: 999.99,
        categoria: "Hogar",
        subcategoria: "",
        descripcion: "Movimiento restaurado",
        creadoEn: new Date().toISOString()
      }],
      ingresos: [{
        id: "restore-income-test",
        fecha: date,
        importe: 125000,
        categoria: "Otros",
        subcategoria: "",
        descripcion: "Ingreso restaurado",
        creadoEn: new Date().toISOString()
      }],
      recurrentes: [],
      pendientes: []
    }
  };
  await page.locator('#backup-import-form [name="archivo"]').setInputFiles({
    name: "mango-restaurar-prueba.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(restoreBackup))
  });
  await page.locator('#backup-import-form [name="modo"]').selectOption("replace");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Procesar copia" }).click();
  await page.getByText("Copia restaurada correctamente.", { exact: true }).waitFor();
  await page.locator(".backup-counts").getByText("gastos: 1 · ingresos: 1 · recurrentes: 0 · pendientes: 0", { exact: true }).waitFor();

  await page.getByRole("button", { name: "Inicio" }).click();
  await page.getByRole("heading", { name: "¿Cómo viene el bolsillo?", level: 1 }).waitFor();
  await page.getByRole("button", { name: "Ver todos" }).click();
  await page.getByRole("heading", { name: "Todos los movimientos" }).waitFor();
  assert.equal(await page.getByText("Movimiento restaurado", { exact: true }).count(), 1);
  assert.equal(await page.getByText("Ingreso restaurado", { exact: true }).count(), 1);
  assert.equal(await page.getByText("Materiales de prueba", { exact: true }).count(), 0);
  assert.equal(await page.getByText('Importado, "extra"; lote', { exact: true }).count(), 0);

  assert.deepEqual(pageErrors, [], `Errores JavaScript en la página: ${pageErrors.join("; ")}`);
  console.log("Prueba de navegador completada: navegación, movimientos, historial, recurrentes, resumen, respaldo, persistencia y modo sin conexión.");
} finally {
  await browser.close();
}
