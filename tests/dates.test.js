import test from "node:test";
import assert from "node:assert/strict";
import { clampDueDate, isRecurrentActiveInPeriod } from "../js/dates.js";

test("ajusta el vencimiento 31 a febrero de año bisiesto", () => {
  assert.equal(clampDueDate("2024-02", 31), "2024-02-29");
});

test("ajusta el vencimiento 31 a febrero de año no bisiesto", () => {
  assert.equal(clampDueDate("2025-02", 31), "2025-02-28");
});

test("ajusta el vencimiento 31 a un mes de 30 días", () => {
  assert.equal(clampDueDate("2025-04", 31), "2025-04-30");
});

test("conserva el día 31 en diciembre", () => {
  assert.equal(clampDueDate("2025-12", 31), "2025-12-31");
});

test("normaliza un día menor que uno al día primero", () => {
  assert.equal(clampDueDate("2025-04", 0), "2025-04-01");
});

test("no genera pendientes antes del mes de activación", () => {
  const recurrent = { activo: true, activoDesde: "2026-11" };
  assert.equal(isRecurrentActiveInPeriod(recurrent, "2026-10"), false);
  assert.equal(isRecurrentActiveInPeriod(recurrent, "2026-11"), true);
  assert.equal(isRecurrentActiveInPeriod(recurrent, "2026-12"), true);
});

test("una configuración inactiva no genera pendientes nuevos", () => {
  assert.equal(isRecurrentActiveInPeriod({ activo: false, activoDesde: "2026-01" }, "2026-11"), false);
});

test("usa la fecha de creación como compatibilidad con copias anteriores", () => {
  const recurrent = { activo: true, creadoEn: "2026-08-19T12:00:00.000Z" };
  assert.equal(isRecurrentActiveInPeriod(recurrent, "2026-07"), false);
  assert.equal(isRecurrentActiveInPeriod(recurrent, "2026-08"), true);
});
