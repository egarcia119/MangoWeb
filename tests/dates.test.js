import test from "node:test";
import assert from "node:assert/strict";
import { clampDueDate } from "../js/dates.js";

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
