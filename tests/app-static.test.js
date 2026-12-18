import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = path => readFileSync(resolve(root, path), "utf8");

test("el HTML apunta a recursos locales existentes", () => {
  const html = read("index.html");
  const references = [...html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)].map(match => match[1]);
  for (const reference of references) {
    assert.ok(existsSync(resolve(root, reference)), `No existe el recurso ${reference}`);
  }
});

test("los módulos importados por la aplicación existen", () => {
  const app = read("js/app.js");
  const imports = [...app.matchAll(/from\s*["'](\.\/[^"']+)["']/g)].map(match => match[1]);
  assert.ok(imports.length > 0, "No se encontraron imports locales");
  for (const reference of imports) {
    assert.ok(existsSync(resolve(root, "js", reference.slice(2))), `No existe el módulo ${reference}`);
  }
});

test("el manifiesto es JSON válido y declara los iconos instalables", () => {
  const manifest = JSON.parse(read("manifest.json"));
  assert.equal(manifest.short_name, "Mango");
  assert.equal(manifest.display, "standalone");
  for (const size of [192, 512]) {
    assert.ok(manifest.icons.some(icon => icon.sizes === `${size}x${size}`));
    const iconPath = resolve(root, `assets/icon-${size}.png`);
    const icon = readFileSync(iconPath);
    assert.equal(icon.readUInt32BE(16), size);
    assert.equal(icon.readUInt32BE(20), size);
  }
});

test("todos los recursos precargados por el Service Worker existen", () => {
  const worker = read("service-worker.js");
  const match = worker.match(/const FILES\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(match, "No se encontró la lista FILES del Service Worker");
  const files = JSON.parse(`[${match[1]}]`);
  for (const path of files) {
    const normalized = path === "./" ? "index.html" : path.replace(/^\.\//, "");
    assert.ok(existsSync(resolve(root, normalized)), `No existe el recurso precargado ${path}`);
  }
});

test("el inicio ofrece acceso al historial unificado", () => {
  const app = read("js/app.js");
  assert.match(app, /data-view-link="historial">Ver todos/);
  assert.match(app, /async function renderAllMovements\(/);
});

test("los estilos no dependen de fuentes descargadas desde terceros", () => {
  const css = read("css/styles.css");
  assert.equal(css.includes("fonts.googleapis.com"), false);
  assert.equal(css.includes("fonts.gstatic.com"), false);
  assert.equal(css.includes("@import url("), false);
});

test("el Service Worker solo elimina cachés identificadas como Mango", () => {
  const worker = read("service-worker.js");
  assert.ok(worker.includes('key.startsWith("mangoweb-")'));
  assert.ok(worker.includes('LEGACY_CACHES = ["mango-shell-v2", "mangoweb-shell-v3", "mangoweb-shell-v4", "mangoweb-shell-v5", "mangoweb-shell-v6"]'));
});

test("la etiqueta de inicio identifica las finanzas del hogar", () => {
  const html = read("index.html");
  const manifest = JSON.parse(read("manifest.json"));
  assert.match(html, /<span class="header-caption">Finanzas del hogar<\/span>/);
  assert.equal(manifest.name, "Mango — Finanzas del hogar");
});


test("formularios y listas recurrentes se muestran plegados inicialmente", () => {
  const app = read("js/app.js");
  assert.match(app, /data-action="toggle-movement-form"/);
  assert.match(app, /data-action="toggle-recurrent-form"/);
  assert.match(app, /<details class="panel collapsible-panel"/);
  assert.match(app, /Pendientes de \$\{escapeHtml\(monthText\(state\.month\)\)\}/);
  assert.match(app, /<span>Configurados<\/span>/);
});

test("los historiales individuales de gastos e ingresos comienzan plegados", () => {
  const app = read("js/app.js");
  assert.ok(app.includes('<details class="panel collapsible-panel">'));
  assert.ok(app.includes('<summary class="collapsible-heading"><span>Historial de ${expense ? "gastos" : "ingresos"}</span>'));
  assert.ok(app.includes('movementList(filtered, kind)</div>'));
});
