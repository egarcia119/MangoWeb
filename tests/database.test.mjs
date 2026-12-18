import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";

globalThis.window = globalThis;
globalThis.indexedDB = new IDBFactory();

const { clampDueDate } = await import("../js/dates.js");

const {
  addRecord,
  getAllRecords,
  payPending,
  updateMovement,
  deleteMovement,
  deleteRecurrent,
  mergeAllData,
  replaceAllData
} = await import("../js/database.js");

const recurrent = {
  id: "recurrent-1",
  nombre: "Internet",
  tipoImporte: "fijo",
  importe: 12500,
  diaVencimiento: 31,
  categoria: "Servicios",
  subcategoria: "",
  descripcion: "",
  activo: true,
  creadoEn: "2026-11-01T10:00:00.000Z"
};
const pending = {
  id: "recurrent-1::2026-11",
  recurrenteId: recurrent.id,
  periodo: "2026-11",
  nombre: recurrent.nombre,
  categoria: recurrent.categoria,
  subcategoria: "",
  tipoImporte: "fijo",
  importe: 12500,
  importePrevisto: 12500,
  vencimiento: "2026-11-30",
  estado: "pendiente",
  creadoEn: "2026-11-01T10:00:00.000Z"
};

await addRecord("recurrentes", recurrent);
await addRecord("pendientes", pending);

const payment = {
  id: "expense-from-recurring",
  fecha: "2026-11-30",
  importe: 12750,
  categoria: "Servicios",
  subcategoria: "",
  descripcion: "Internet noviembre",
  recurrenteId: recurrent.id,
  pendienteId: pending.id,
  creadoEn: "2026-11-30T12:00:00.000Z"
};

await payPending(pending.id, payment);
let pendingAfterPayment = (await getAllRecords("pendientes"))[0];
assert.equal(pendingAfterPayment.estado, "pagado");
assert.equal(pendingAfterPayment.importe, 12750);
assert.equal((await getAllRecords("gastos")).length, 1);

await updateMovement("gastos", { ...payment, importe: 13000, fecha: "2026-11-29" });
pendingAfterPayment = (await getAllRecords("pendientes"))[0];
assert.equal(pendingAfterPayment.importe, 13000);
assert.equal(pendingAfterPayment.fechaPago, "2026-11-29");

await deleteMovement("gastos", payment.id);
let pendingAfterDelete = (await getAllRecords("pendientes"))[0];
assert.equal((await getAllRecords("gastos")).length, 0);
assert.equal(pendingAfterDelete.estado, "pendiente");
assert.equal(pendingAfterDelete.importe, 12500);
assert.equal(pendingAfterDelete.movimientoId, null);

const secondRecurrent = { ...recurrent, id: "recurrent-2", nombre: "Luz" };
const secondPending = {
  ...pending,
  id: "recurrent-2::2026-11",
  recurrenteId: "recurrent-2",
  nombre: "Luz"
};
await addRecord("recurrentes", secondRecurrent);
await addRecord("pendientes", secondPending);
await deleteRecurrent("recurrent-2");
assert.equal((await getAllRecords("recurrentes")).some(item => item.id === "recurrent-2"), false);
assert.equal((await getAllRecords("pendientes")).some(item => item.recurrenteId === "recurrent-2"), false);

const imported = {
  gastos: [{
    id: "imported-expense",
    fecha: "2026-11-15",
    importe: 500,
    categoria: "Víveres",
    subcategoria: "",
    descripcion: "Compra",
    creadoEn: "2026-11-15T12:00:00.000Z"
  }],
  ingresos: [],
  recurrentes: [],
  pendientes: []
};
const firstMerge = await mergeAllData(imported);
const secondMerge = await mergeAllData(imported);
assert.equal(firstMerge.gastos, 1);
assert.equal(secondMerge.gastos, 0);
assert.equal((await getAllRecords("gastos")).length, 1);

await replaceAllData({ gastos: [], ingresos: [], recurrentes: [], pendientes: [] });
for (const name of ["gastos", "ingresos", "recurrentes", "pendientes"]) {
  assert.equal((await getAllRecords(name)).length, 0, `Expected ${name} to be cleared by restore`);
}

assert.equal(clampDueDate("2026-02", 31), "2026-02-28");
assert.equal(clampDueDate("2024-02", 31), "2024-02-29");
assert.equal(clampDueDate("2026-04", 31), "2026-04-30");
assert.equal(clampDueDate("2026-05", 31), "2026-05-31");


const thirdRecurrent = { ...recurrent, id: "recurrent-3", nombre: "Seguro" };
const thirdPending = {
  ...pending,
  id: "recurrent-3::2026-11",
  recurrenteId: "recurrent-3",
  nombre: "Seguro",
  estado: "pagado",
  importe: 8900,
  movimientoId: "expense-paid-preserved"
};
const preservedPayment = {
  ...payment,
  id: "expense-paid-preserved",
  recurrenteId: "recurrent-3",
  pendienteId: thirdPending.id,
  importe: 8900
};
await addRecord("recurrentes", thirdRecurrent);
await addRecord("pendientes", thirdPending);
await addRecord("gastos", preservedPayment);
await deleteRecurrent("recurrent-3");
assert.equal((await getAllRecords("recurrentes")).some(item => item.id === "recurrent-3"), false);
assert.equal((await getAllRecords("pendientes")).some(item => item.id === thirdPending.id && item.estado === "pagado"), true);
assert.equal((await getAllRecords("gastos")).some(item => item.id === preservedPayment.id), true);

console.log("Database and due-date tests passed: atomic payment, edit/delete consistency, recurrent cleanup, deduplicated merge and full restore.");
