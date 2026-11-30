import { clampDueDate, isRecurrentActiveInPeriod } from "./dates.js";
import {
  addRecord, updateRecord, updateMovement, deleteMovement, deleteRecurrent,
  getAllRecords, getAllData, getMovements, payPending,
  replaceAllData, mergeAllData
} from "./database.js";

const GASTOS = ["Servicios", "Víveres", "Obra", "Transporte", "Salud", "Hogar", "Ropa", "Ocio", "Actividades", "Otros"];
const SUBCATEGORIAS_OBRA = ["Albañil", "Conducción técnica", "Corralón", "Instalación", "Parquización", "Impuesto", "Otra"];
const INGRESOS = ["Sueldo", "Trabajo independiente", "Otros"];
const STORES = ["gastos", "ingresos", "recurrentes", "pendientes"];

const screen = document.querySelector("#screen");
const toast = document.querySelector("#toast");
const nav = [...document.querySelectorAll("[data-view]")];
const settingsButton = document.querySelector("#settings-button");

const state = {
  view: "inicio",
  showAmounts: false,
  month: currentMonth(),
  filters: {
    gasto: { desde: "", hasta: "", categoria: "" },
    ingreso: { desde: "", hasta: "", categoria: "" },
    todos: { desde: "", hasta: "", categoria: "", tipo: "" }
  },
  editingMovementId: null,
  editingRecurrentId: null,
  payingPendingId: null
};

let toastTimer;

function currentMonth() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function makeId(prefix = "mango") {
  return globalThis.crypto?.randomUUID?.() || `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function money(value) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2
  }).format(Number(value) || 0);
}

function amount(value) {
  return state.showAmounts ? money(value) : "••••••";
}

function dateText(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "Fecha no disponible";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function monthText(value) {
  const [year, month] = value.split("-").map(Number);
  const label = new Date(year, month - 1, 1).toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  return label.replace(/^\\p{L}/u, letter => letter.toLocaleUpperCase("es-AR"));
}

function heading(kicker, title, subtitle) {
  return `<div class="page-heading"><div><p class="eyebrow">${escapeHtml(kicker)}</p><h1>${escapeHtml(title)}</h1><p class="subtitle">${escapeHtml(subtitle)}</p></div></div>`;
}

function empty(title, description) {
  return `<div class="empty-state"><strong>${escapeHtml(title)}</strong>${escapeHtml(description)}</div>`;
}

function toastMessage(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2800);
}

function updateNav() {
  nav.forEach(button => {
    const active = button.dataset.view === state.view || (state.view === "historial" && button.dataset.view === "gastos");
    button.classList.toggle("is-active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (settingsButton) settingsButton.setAttribute("aria-current", state.view === "configuracion" ? "page" : "false");
}

function categoryOptions(categories, selected = "") {
  return `<option value="">Seleccionar categoría</option>` + categories.map(category =>
    `<option value="${escapeHtml(category)}" ${selected === category ? "selected" : ""}>${escapeHtml(category)}</option>`
  ).join("");
}

function subcategoryField(selected = "", visible = false) {
  return `<div class="field" data-subcategory-field ${visible ? "" : "hidden"}>
    <label>Subcategoría de Obra</label>
    <select name="subcategoria" ${visible ? "required" : ""}>
      <option value="">Seleccionar subcategoría</option>
      ${SUBCATEGORIAS_OBRA.map(category => `<option value="${escapeHtml(category)}" ${selected === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}
    </select>
  </div>`;
}

function movementRow(item, options = {}) {
  const { masked = false, actions = false } = options;
  const details = [item.categoria, item.subcategoria, item.descripcion].filter(Boolean).join(" · ");
  const sign = item.tipo === "ingreso" ? "+" : "−";
  return `<div class="movement-row">
    <div class="movement-main">
      <div class="movement-title">${escapeHtml(item.descripcion || item.categoria || (item.tipo === "ingreso" ? "Ingreso" : "Gasto"))}</div>
      <div class="movement-meta">${dateText(item.fecha)} · ${escapeHtml(details)}</div>
    </div>
    <div class="movement-right">
      <div class="movement-amount ${item.tipo === "ingreso" ? "income" : ""}">${masked ? "••••••" : sign + money(item.importe)}</div>
      ${actions ? `<div class="row-actions">
        <button class="text-button" type="button" data-action="edit-movement" data-id="${escapeHtml(item.id)}" data-kind="${item.tipo}">Editar</button>
        <button class="text-button danger-text" type="button" data-action="delete-movement" data-id="${escapeHtml(item.id)}" data-kind="${item.tipo}">Eliminar</button>
      </div>` : ""}
    </div>
  </div>`;
}

function movementForm(kind) {
  const expense = kind === "gasto";
  const categories = expense ? GASTOS : INGRESOS;
  return `<section class="panel">
    <h2>${expense ? "Nuevo gasto" : "Nuevo ingreso"}</h2>
    <form id="movement-form" data-kind="${kind}">
      <div class="form-grid">
        <div class="field"><label>Fecha</label><input name="fecha" type="date" value="${today()}" required></div>
        <div class="field"><label>Importe (ARS)</label><input name="importe" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0,00" required></div>
        <div class="field ${expense ? "" : "full-width"}"><label>Categoría</label><select name="categoria" required>${categoryOptions(categories)}</select></div>
        ${expense ? subcategoryField() : ""}
        <div class="field full-width"><label>Descripción <span class="field-hint">(opcional)</span></label><input name="descripcion" type="text" maxlength="120" placeholder="Agregar un detalle"></div>
        <div class="form-actions"><button class="button" type="submit">Anotar ${expense ? "gasto" : "ingreso"}</button></div>
      </div>
    </form>
  </section>`;
}

function editMovementForm(item) {
  const expense = item.tipo === "gasto";
  const categories = expense ? GASTOS : INGRESOS;
  const isWork = expense && item.categoria === "Obra";
  return `<form class="edit-record-form" id="edit-movement-form" data-kind="${item.tipo}" data-id="${escapeHtml(item.id)}">
    <div class="form-grid">
      <div class="field"><label>Fecha</label><input name="fecha" type="date" value="${escapeHtml(item.fecha)}" required></div>
      <div class="field"><label>Importe (ARS)</label><input name="importe" type="number" min="0.01" step="0.01" value="${Number(item.importe).toFixed(2)}" required></div>
      <div class="field ${expense ? "" : "full-width"}"><label>Categoría</label><select name="categoria" required>${categoryOptions(categories, item.categoria)}</select></div>
      ${expense ? subcategoryField(item.subcategoria, isWork) : ""}
      <div class="field full-width"><label>Descripción</label><input name="descripcion" type="text" maxlength="120" value="${escapeHtml(item.descripcion)}"></div>
      <div class="form-actions">
        <button class="button secondary" type="button" data-action="cancel-edit-movement">Cancelar</button>
        <button class="button" type="submit">Guardar cambios</button>
      </div>
    </div>
  </form>`;
}

function pendingRow(pending, compact = false) {
  const title = pending.nombre || pending.descripcion || pending.categoria || "Pago recurrente";
  const detail = `Vence ${dateText(pending.vencimiento)} · ${pending.estado === "pagado" ? "Pagado" : "Pendiente"}`;
  const value = state.showAmounts ? (pending.importe == null ? "A completar" : money(pending.importe)) : "••••••";
  return `<div class="movement-row">
    <div class="movement-main"><div class="movement-title">${escapeHtml(title)}</div><div class="movement-meta">${escapeHtml(detail)}</div></div>
    <div class="movement-right">
      <div class="movement-amount">${escapeHtml(value)}</div>
      ${pending.estado === "pendiente" ? `<div class="row-actions"><button class="text-button" type="button" data-action="pay-pending" data-id="${escapeHtml(pending.id)}">${compact ? "Pagar" : "Registrar pago"}</button></div>` : ""}
    </div>
  </div>`;
}

async function ensurePendingForMonth(period) {
  const recurrents = await getAllRecords("recurrentes");
  const pending = await getAllRecords("pendientes");
  const existingIds = new Set(pending.map(item => item.id));

  for (const recurrent of recurrents) {
    if (!isRecurrentActiveInPeriod(recurrent, period)) continue;
    const id = `${recurrent.id}::${period}`;
    if (existingIds.has(id)) continue;

    const item = {
      id,
      recurrenteId: recurrent.id,
      periodo: period,
      nombre: recurrent.nombre,
      categoria: recurrent.categoria,
      subcategoria: recurrent.subcategoria || "",
      descripcion: recurrent.descripcion || "",
      tipoImporte: recurrent.tipoImporte,
      importe: recurrent.tipoImporte === "fijo" ? Number(recurrent.importe) : null,
      importePrevisto: recurrent.tipoImporte === "fijo" ? Number(recurrent.importe) : null,
      vencimiento: clampDueDate(period, recurrent.diaVencimiento),
      estado: "pendiente",
      creadoEn: new Date().toISOString()
    };

    try {
      await addRecord("pendientes", item);
      existingIds.add(id);
    } catch (error) {
      if (error?.name !== "ConstraintError") throw error;
    }
  }
}

async function renderHome() {
  await ensurePendingForMonth(state.month);
  const [movements, pendingAll] = await Promise.all([getMovements(), getAllRecords("pendientes")]);
  const periodMovements = movements.filter(item => item.fecha?.startsWith(state.month));
  const expenses = periodMovements.filter(item => item.tipo === "gasto").reduce((sum, item) => sum + Number(item.importe), 0);
  const incomes = periodMovements.filter(item => item.tipo === "ingreso").reduce((sum, item) => sum + Number(item.importe), 0);
  const pending = pendingAll.filter(item => item.periodo === state.month && item.estado === "pendiente")
    .sort((a, b) => a.vencimiento.localeCompare(b.vencimiento));
  const recent = movements.slice(0, 5);

  screen.innerHTML = `
    ${heading("Con la plata en orden", "¿Cómo viene el bolsillo?", "Un vistazo al balance del mes.")}
    <div class="month-row">
      <div class="month-control"><label for="month-picker">Período</label><div class="month-picker-wrap"><span class="month-display" aria-hidden="true">${escapeHtml(monthText(state.month))}</span><input id="month-picker" type="month" value="${state.month}" aria-label="Cambiar período"></div></div>
      <button class="amount-toggle" type="button" data-action="toggle-amounts" aria-pressed="${state.showAmounts}">${state.showAmounts ? "Ocultar importes" : "Mostrar importes"}</button>
    </div>
    <section class="metrics-grid" aria-label="Balance del período">
      <article class="metric-card"><span class="metric-label">Ingresos</span><strong class="metric-value">${amount(incomes)}</strong></article>
      <article class="metric-card"><span class="metric-label">Gastos</span><strong class="metric-value">${amount(expenses)}</strong></article>
      <article class="metric-card balance"><span class="metric-label">Disponible</span><strong class="metric-value">${amount(incomes - expenses)}</strong></article>
    </section>
    <div class="quick-actions">
      <button class="button" type="button" data-action="new-expense">+ Anotar gasto</button>
      <button class="button secondary" type="button" data-action="new-income">+ Anotar ingreso</button>
    </div>
    <section class="panel">
      <div class="section-heading"><h2>Pagos pendientes</h2><button class="text-button" type="button" data-view-link="recurrentes">Ver recurrentes</button></div>
      <div class="movement-list">${pending.length ? pending.slice(0, 4).map(item => pendingRow(item, true)).join("") : empty("No hay pagos pendientes", "Los pagos pendientes del período aparecen en esta sección.")}</div>
    </section>
    <section class="panel">
      <div class="section-heading"><h2>Últimos movimientos</h2><button class="text-button" type="button" data-view-link="historial">Ver todos</button></div>
      <div class="movement-list">${recent.length ? recent.map(item => movementRow(item, { masked: !state.showAmounts })).join("") : empty("Todavía no hay movimientos", "Cuando registres un gasto o ingreso, aparecerá acá.")}</div>
    </section>`;
}

async function renderAllMovements() {
  const [gastos, ingresos] = await Promise.all([
    getAllRecords("gastos"),
    getAllRecords("ingresos")
  ]);
  const filters = state.filters.todos;
  const categories = [...new Set([...GASTOS, ...INGRESOS])];
  const items = [
    ...gastos.map(item => ({ ...item, tipo: "gasto" })),
    ...ingresos.map(item => ({ ...item, tipo: "ingreso" }))
  ].sort((a, b) =>
    String(b.fecha).localeCompare(String(a.fecha)) ||
    String(b.creadoEn).localeCompare(String(a.creadoEn))
  );
  const filtered = items.filter(item =>
    (!filters.desde || item.fecha >= filters.desde) &&
    (!filters.hasta || item.fecha <= filters.hasta) &&
    (!filters.tipo || item.tipo === filters.tipo) &&
    (!filters.categoria || item.categoria === filters.categoria)
  );

  screen.innerHTML = `
    ${heading("Registro completo", "Todos los movimientos", "Consultá y administrá todos tus gastos e ingresos desde un solo lugar.")}
    <section class="panel">
      <div class="section-heading"><h2>Historial</h2><span class="movement-meta">${filtered.length} de ${items.length}</span></div>
      <form id="all-history-filter" class="filter-grid">
        <div class="field"><label>Desde</label><input name="desde" type="date" value="${escapeHtml(filters.desde)}"></div>
        <div class="field"><label>Hasta</label><input name="hasta" type="date" value="${escapeHtml(filters.hasta)}"></div>
        <div class="field"><label>Tipo</label><select name="tipo"><option value="">Todos</option><option value="gasto" ${filters.tipo === "gasto" ? "selected" : ""}>Gastos</option><option value="ingreso" ${filters.tipo === "ingreso" ? "selected" : ""}>Ingresos</option></select></div>
        <div class="field"><label>Categoría</label><select name="categoria">${categoryOptions(categories, filters.categoria)}</select></div>
        <div class="filter-actions"><button class="button secondary" type="button" data-action="clear-all-filters">Limpiar</button><button class="button" type="submit">Filtrar</button></div>
      </form>
      <div class="movement-list history-list">${movementList(filtered, "todos")}</div>
    </section>`;
}

function movementList(items, kind) {
  if (!items.length) return empty("No hay movimientos para mostrar", "Probá cambiar los filtros o registrá un movimiento.");
  return items.map(item => {
    if (state.editingMovementId === item.id) return `<div class="edit-record-wrap">${editMovementForm(item)}</div>`;
    return movementRow(item, { actions: true, masked: !state.showAmounts });
  }).join("");
}

async function renderMovements(kind) {
  const expense = kind === "gasto";
  const storeName = expense ? "gastos" : "ingresos";
  const categories = expense ? GASTOS : INGRESOS;
  const filters = state.filters[kind];
  const raw = await getAllRecords(storeName);
  const items = raw.map(item => ({ ...item, tipo: kind }))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creadoEn).localeCompare(String(a.creadoEn)));
  const filtered = items.filter(item =>
    (!filters.desde || item.fecha >= filters.desde) &&
    (!filters.hasta || item.fecha <= filters.hasta) &&
    (!filters.categoria || item.categoria === filters.categoria)
  );

  screen.innerHTML = `
    ${heading("Registro", expense ? "Gastos" : "Ingresos", expense ? "Anotá y consultá tus consumos y pagos." : "Registrá y consultá el dinero que entra.")}
    ${movementForm(kind)}
    <section class="panel">
      <div class="section-heading"><h2>Historial de ${expense ? "gastos" : "ingresos"}</h2><span class="movement-meta">${filtered.length} de ${items.length}</span></div>
      <form id="history-filter" data-kind="${kind}" class="filter-grid">
        <div class="field"><label>Desde</label><input name="desde" type="date" value="${escapeHtml(filters.desde)}"></div>
        <div class="field"><label>Hasta</label><input name="hasta" type="date" value="${escapeHtml(filters.hasta)}"></div>
        <div class="field"><label>Categoría</label><select name="categoria">${categoryOptions(categories, filters.categoria)}</select></div>
        <div class="filter-actions"><button class="button secondary" type="button" data-action="clear-filters" data-kind="${kind}">Limpiar</button><button class="button" type="submit">Filtrar</button></div>
      </form>
      <div class="movement-list history-list">${movementList(filtered, kind)}</div>
    </section>`;
}

function recurrentForm(record = null) {
  const editing = Boolean(record);
  const fixed = (record?.tipoImporte || "fijo") === "fijo";
  const work = record?.categoria === "Obra";
  return `<section class="panel">
    <div class="section-heading"><h2>${editing ? "Editar gasto recurrente" : "Nuevo gasto recurrente"}</h2>${editing ? '<button class="text-button" type="button" data-action="cancel-edit-recurrent">Cancelar</button>' : ""}</div>
    <form id="recurrent-form" data-id="${editing ? escapeHtml(record.id) : ""}">
      <div class="form-grid">
        <div class="field full-width"><label>Nombre del pago</label><input name="nombre" type="text" maxlength="90" value="${escapeHtml(record?.nombre || "")}" placeholder="Por ejemplo: Internet, alquiler" required></div>
        <div class="field"><label>Tipo de importe</label><select name="tipoImporte"><option value="fijo" ${fixed ? "selected" : ""}>Fijo</option><option value="variable" ${!fixed ? "selected" : ""}>Variable</option></select></div>
        <div class="field" data-fixed-amount ${fixed ? "" : "hidden"}><label>Importe habitual (ARS)</label><input name="importe" type="number" min="0.01" step="0.01" value="${fixed && record?.importe != null ? Number(record.importe).toFixed(2) : ""}" ${fixed ? "required" : ""} placeholder="0,00"></div>
        <div class="field"><label>Día de vencimiento</label><input name="diaVencimiento" type="number" min="1" max="31" step="1" value="${escapeHtml(record?.diaVencimiento ?? 10)}" required><span class="field-hint">En meses más cortos se usa el último día del mes, sin cambiar este valor.</span></div>
        <div class="field"><label>Categoría</label><select name="categoria" required>${categoryOptions(GASTOS, record?.categoria || "")}</select></div>
        ${subcategoryField(record?.subcategoria || "", work)}
        <div class="field full-width"><label>Descripción <span class="field-hint">(opcional)</span></label><input name="descripcion" type="text" maxlength="120" value="${escapeHtml(record?.descripcion || "")}" placeholder="Detalle adicional"></div>
        <div class="form-actions"><button class="button" type="submit">${editing ? "Guardar cambios" : "Agregar recurrente"}</button></div>
      </div>
    </form>
  </section>`;
}

function recurrentRow(item) {
  return `<div class="movement-row recurrent-row">
    <div class="movement-main">
      <div class="movement-title">${escapeHtml(item.nombre)}</div>
      <div class="movement-meta">${escapeHtml(item.categoria)}${item.subcategoria ? " · " + escapeHtml(item.subcategoria) : ""} · Vence el día ${item.diaVencimiento} · ${item.tipoImporte === "fijo" ? "Fijo" : "Variable"} · ${item.activo ? "Activo" : "Inactivo"}</div>
    </div>
    <div class="movement-right">
      <div class="movement-amount">${state.showAmounts ? (item.tipoImporte === "fijo" ? money(item.importe) : "Variable") : "••••••"}</div>
      <div class="row-actions">
        <button class="text-button" type="button" data-action="edit-recurrent" data-id="${escapeHtml(item.id)}">Editar</button>
        <button class="text-button" type="button" data-action="toggle-recurrent" data-id="${escapeHtml(item.id)}">${item.activo ? "Desactivar" : "Activar"}</button>
        <button class="text-button danger-text" type="button" data-action="delete-recurrent" data-id="${escapeHtml(item.id)}">Eliminar</button>
      </div>
    </div>
  </div>`;
}

function pendingPaymentForm(pending) {
  const isVariable = pending.importe == null;
  return `<section class="panel pay-panel">
    <div class="section-heading"><h2>Registrar pago</h2><button class="text-button" type="button" data-action="cancel-pay">Cancelar</button></div>
    <p class="subtitle">${escapeHtml(pending.nombre)} · Vencimiento ${dateText(pending.vencimiento)}</p>
    <form id="pending-payment-form" data-id="${escapeHtml(pending.id)}">
      <div class="form-grid">
        <div class="field"><label>Fecha de pago</label><input name="fecha" type="date" value="${today()}" required></div>
        <div class="field"><label>Importe pagado (ARS)</label><input name="importe" type="number" min="0.01" step="0.01" value="${isVariable ? "" : Number(pending.importe).toFixed(2)}" placeholder="0,00" required></div>
        <div class="field full-width"><label>Descripción <span class="field-hint">(opcional)</span></label><input name="descripcion" type="text" maxlength="120" value="${escapeHtml(pending.descripcion || pending.nombre)}"></div>
        <div class="form-actions"><button class="button" type="submit">Confirmar pago</button></div>
      </div>
    </form>
  </section>`;
}

async function renderRecurrentes() {
  await ensurePendingForMonth(state.month);
  const [recurrents, allPending] = await Promise.all([getAllRecords("recurrentes"), getAllRecords("pendientes")]);
  const pendings = allPending.filter(item => item.periodo === state.month)
    .sort((a, b) => a.vencimiento.localeCompare(b.vencimiento));
  const currentEdit = state.editingRecurrentId ? recurrents.find(item => item.id === state.editingRecurrentId) : null;
  const currentPay = state.payingPendingId ? pendings.find(item => item.id === state.payingPendingId && item.estado === "pendiente") : null;
  const active = recurrents.filter(item => item.activo);
  const inactive = recurrents.filter(item => !item.activo);

  screen.innerHTML = `
    ${heading("Organización", "Pagos recurrentes", "Configurá los compromisos que se repiten cada mes.")}
    <div class="month-row"><div class="month-control"><label for="recurrent-month">Período</label><input id="recurrent-month" type="month" value="${state.month}"></div></div>
    ${currentEdit ? recurrentForm(currentEdit) : recurrentForm()}
    ${currentPay ? pendingPaymentForm(currentPay) : ""}
    <section class="panel">
      <div class="section-heading"><h2>Pendientes de ${escapeHtml(monthText(state.month))}</h2><span class="movement-meta">${pendings.filter(item => item.estado === "pendiente").length} pendientes</span></div>
      <div class="movement-list">${pendings.length ? pendings.map(item => pendingRow(item)).join("") : empty("No hay pagos para este período", "Al agregar gastos recurrentes, acá aparecerá un pendiente por mes.")}</div>
    </section>
    <section class="panel">
      <div class="section-heading"><h2>Configurados</h2><span class="movement-meta">${active.length} activos</span></div>
      <div class="movement-list">${active.length ? active.map(recurrentRow).join("") : empty("Todavía no configuraste pagos", "Podés agregar servicios, cuotas y otros compromisos mensuales.")}</div>
    </section>
    ${inactive.length ? `<section class="panel"><h2>Inactivos</h2><div class="movement-list">${inactive.map(recurrentRow).join("")}</div></section>` : ""}
    <p class="notice">Los pagos pendientes no se suman a los gastos del mes. El gasto se registra recién cuando confirmás el pago. Los cambios en una configuración no modifican períodos que ya fueron generados.</p>`;
}

function breakdownRows(entries, total) {
  if (!entries.length) return empty("Sin movimientos", "No hay importes para esta categoría en el período.");
  const max = Math.max(...entries.map(entry => entry.total), 0);
  return entries.map(entry => {
    const percent = total > 0 ? (entry.total / total) * 100 : 0;
    const width = max > 0 ? (entry.total / max) * 100 : 0;
    return `<div class="breakdown-row">
      <div class="breakdown-label"><span>${escapeHtml(entry.label)}</span><strong>${amount(entry.total)}</strong></div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.max(0, Math.min(width, 100))}%"></div></div>
      <div class="breakdown-percent">${percent.toLocaleString("es-AR", { maximumFractionDigits: 1 })}% del total</div>
    </div>`;
  }).join("");
}

function totalsBy(items, key) {
  const map = new Map();
  for (const item of items) {
    const label = item[key] || "Sin categoría";
    map.set(label, (map.get(label) || 0) + Number(item.importe));
  }
  return [...map.entries()].map(([label, total]) => ({ label, total })).sort((a, b) => b.total - a.total);
}

async function renderResumen() {
  const movements = (await getMovements()).filter(item => item.fecha?.startsWith(state.month));
  const expenses = movements.filter(item => item.tipo === "gasto");
  const incomes = movements.filter(item => item.tipo === "ingreso");
  const expenseTotal = expenses.reduce((sum, item) => sum + Number(item.importe), 0);
  const incomeTotal = incomes.reduce((sum, item) => sum + Number(item.importe), 0);
  const workItems = expenses.filter(item => item.categoria === "Obra");
  const workTotal = workItems.reduce((sum, item) => sum + Number(item.importe), 0);
  const expenseGroups = totalsBy(expenses, "categoria");
  const incomeGroups = totalsBy(incomes, "categoria");
  const workGroups = totalsBy(workItems, "subcategoria");

  screen.innerHTML = `
    ${heading("Análisis", "Resumen mensual", "Ingresos, gastos y distribución por categorías.")}
    <div class="month-row"><div class="month-control"><label for="summary-month">Período</label><input id="summary-month" type="month" value="${state.month}"></div></div>
    <section class="metrics-grid" aria-label="Totales del mes">
      <article class="metric-card"><span class="metric-label">Ingresos</span><strong class="metric-value">${amount(incomeTotal)}</strong></article>
      <article class="metric-card"><span class="metric-label">Gastos</span><strong class="metric-value">${amount(expenseTotal)}</strong></article>
      <article class="metric-card balance"><span class="metric-label">Balance</span><strong class="metric-value">${amount(incomeTotal - expenseTotal)}</strong></article>
    </section>
    <section class="panel">
      <div class="section-heading"><h2>Gastos por categoría</h2><strong class="panel-total">${amount(expenseTotal)}</strong></div>
      <div class="breakdown-list">${breakdownRows(expenseGroups, expenseTotal)}</div>
    </section>
    <section class="panel">
      <div class="section-heading"><h2>Ingresos por categoría</h2><strong class="panel-total">${amount(incomeTotal)}</strong></div>
      <div class="breakdown-list">${breakdownRows(incomeGroups, incomeTotal)}</div>
    </section>
    <section class="panel">
      <div class="section-heading"><h2>Detalle de Obra</h2><strong class="panel-total">${amount(workTotal)}</strong></div>
      <div class="breakdown-list">${breakdownRows(workGroups, workTotal)}</div>
    </section>`;
}

async function renderConfiguracion() {
  const data = await getAllData();
  const counts = STORES.map(name => `${name}: ${data[name].length}`).join(" · ");
  screen.innerHTML = `
    ${heading("Preferencias", "Configuración y respaldos", "Tus datos permanecen en este navegador y dispositivo.")}
    <section class="panel">
      <h2>Copia de seguridad</h2>
      <p class="subtitle">La copia JSON incluye gastos, ingresos, configuraciones recurrentes y pendientes. Guardala en un lugar seguro para poder recuperarla en este u otro dispositivo.</p>
      <p class="backup-counts">${escapeHtml(counts)}</p>
      <div class="quick-actions">
        <button class="button" type="button" data-action="export-json">Exportar copia JSON</button>
        <button class="button secondary" type="button" data-action="export-csv">Exportar movimientos CSV</button>
      </div>
    </section>
    <section class="panel">
      <h2>Restaurar o incorporar una copia JSON</h2>
      <p class="subtitle">Restaurar reemplaza todos los datos locales. Incorporar agrega registros nuevos y omite los identificadores que ya existen.</p>
      <form id="backup-import-form">
        <div class="form-grid">
          <div class="field full-width"><label>Archivo de copia JSON</label><input name="archivo" type="file" accept=".json,application/json" required></div>
          <div class="field"><label>Operación</label><select name="modo"><option value="merge">Incorporar sin duplicar</option><option value="replace">Restaurar y reemplazar todo</option></select></div>
          <div class="form-actions"><button class="button" type="submit">Procesar copia</button></div>
        </div>
      </form>
    </section>
    <p class="notice">Mango no envía tus movimientos a ningún servidor. Cada dispositivo mantiene su propia base local. Para trasladar información entre dispositivos, exportá una copia e importala manualmente en el otro.</p>
    <section class="panel">
      <h2>Acerca de Mango</h2>
      <p class="subtitle">Versión inicial en desarrollo. Moneda: pesos argentinos (ARS). Fechas: DD/MM/AAAA.</p>
    </section>`;
}

async function render() {
  updateNav();
  try {
    if (state.view === "inicio") await renderHome();
    else if (state.view === "gastos") await renderMovements("gasto");
    else if (state.view === "ingresos") await renderMovements("ingreso");
    else if (state.view === "historial") await renderAllMovements();
    else if (state.view === "recurrentes") await renderRecurrentes();
    else if (state.view === "resumen") await renderResumen();
    else if (state.view === "configuracion") await renderConfiguracion();
  } catch (error) {
    console.error(error);
    screen.innerHTML = `<section class="panel placeholder-panel"><h2>No pudimos abrir tus datos</h2><p class="subtitle">${escapeHtml(error.message || "Ocurrió un error inesperado.")}</p><button class="button" data-action="retry" type="button">Volver a intentar</button></section>`;
  }
}

function changeView(view) {
  state.view = view;
  state.editingMovementId = null;
  state.editingRecurrentId = null;
  state.payingPendingId = null;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function saveMovement(form, isEdit = false) {
  const kind = form.dataset.kind;
  const data = new FormData(form);
  const value = Number(data.get("importe"));
  const category = String(data.get("categoria") || "");
  const subcategory = String(data.get("subcategoria") || "");

  if (!Number.isFinite(value) || value <= 0) throw new Error("Ingresá un importe mayor que cero.");
  if (kind === "gasto" && category === "Obra" && !subcategory) throw new Error("Seleccioná una subcategoría de Obra.");

  const existing = isEdit ? await getAllRecords(kind === "gasto" ? "gastos" : "ingresos") : [];
  const oldRecord = isEdit ? existing.find(item => item.id === form.dataset.id) : null;
  if (isEdit && !oldRecord) throw new Error("No encontramos el movimiento que querés editar.");

  const record = {
    ...(oldRecord || {}),
    id: oldRecord?.id || makeId(),
    fecha: String(data.get("fecha")),
    importe: Math.round(value * 100) / 100,
    categoria: category,
    subcategoria: kind === "gasto" && category === "Obra" ? subcategory : "",
    descripcion: String(data.get("descripcion") || "").trim(),
    creadoEn: oldRecord?.creadoEn || new Date().toISOString(),
    actualizadoEn: isEdit ? new Date().toISOString() : undefined
  };
  await (isEdit
    ? updateMovement(kind === "gasto" ? "gastos" : "ingresos", record)
    : addRecord(kind === "gasto" ? "gastos" : "ingresos", record));
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportJson() {
  const stores = await getAllData();
  const backup = {
    format: "mango-backup",
    version: 1,
    generatedAt: new Date().toISOString(),
    stores
  };
  const stamp = today();
  downloadFile(`mango-respaldo-${stamp}.json`, JSON.stringify(backup, null, 2), "application/json;charset=utf-8");
  toastMessage("Copia JSON preparada.");
}

function csvCell(value) {
  return '"' + String(value ?? "").replace(/"/g, '""') + '"';
}

async function exportCsv() {
  const movements = await getMovements();
  const rows = [
    ["Tipo", "Fecha", "Importe", "Categoría", "Subcategoría", "Descripción"],
    ...movements.map(item => [
      item.tipo === "gasto" ? "Gasto" : "Ingreso",
      dateText(item.fecha),
      Number(item.importe).toFixed(2).replace(".", ","),
      item.categoria,
      item.subcategoria || "",
      item.descripcion || ""
    ])
  ];
  const csv = "\uFEFF" + rows.map(row => row.map(csvCell).join(";")).join("\r\n");
  downloadFile(`mango-movimientos-${today()}.csv`, csv, "text/csv;charset=utf-8");
  toastMessage("Archivo CSV preparado.");
}

function validateBackup(parsed) {
  if (!parsed || parsed.format !== "mango-backup" || parsed.version !== 1 || !parsed.stores) {
    throw new Error("El archivo no es una copia válida de Mango o tiene una versión no compatible.");
  }
  const validPeriod = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || "");
  const validDate = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  };
  for (const name of STORES) {
    if (!Array.isArray(parsed.stores[name])) throw new Error(`La copia no contiene una lista válida de ${name}.`);
    const seen = new Set();
    for (const record of parsed.stores[name]) {
      if (!record || typeof record.id !== "string" || !record.id.trim()) throw new Error(`Hay un registro sin identificador válido en ${name}.`);
      if (seen.has(record.id)) throw new Error(`Hay identificadores duplicados dentro de ${name}.`);
      seen.add(record.id);

      if (name === "gastos" || name === "ingresos") {
        if (!validDate(record.fecha) || !Number.isFinite(Number(record.importe)) || Number(record.importe) <= 0 || typeof record.categoria !== "string") {
          throw new Error(`Hay un movimiento con datos inválidos en ${name}.`);
        }
      } else if (name === "recurrentes") {
        if (typeof record.nombre !== "string" || !["fijo", "variable"].includes(record.tipoImporte) ||
            !Number.isInteger(Number(record.diaVencimiento)) || Number(record.diaVencimiento) < 1 ||
            Number(record.diaVencimiento) > 31 || typeof record.categoria !== "string" || typeof record.activo !== "boolean" ||
            (record.activoDesde != null && !validPeriod(record.activoDesde)) ||
            (record.tipoImporte === "fijo" && (!Number.isFinite(Number(record.importe)) || Number(record.importe) <= 0))) {
          throw new Error("Hay una configuración recurrente con datos inválidos.");
        }
      } else if (name === "pendientes") {
        if (!validPeriod(record.periodo) || !validDate(record.vencimiento) ||
            !["pendiente", "pagado"].includes(record.estado) || typeof record.recurrenteId !== "string" ||
            (record.importe != null && (!Number.isFinite(Number(record.importe)) || Number(record.importe) <= 0))) {
          throw new Error("Hay un pago pendiente con datos inválidos.");
        }
      }
    }
  }
  return parsed.stores;
}

async function importBackup(form) {
  const data = new FormData(form);
  const file = data.get("archivo");
  const mode = data.get("modo");
  if (!(file instanceof File) || file.size === 0) throw new Error("Seleccioná un archivo JSON.");
  const parsed = JSON.parse(await file.text());
  const stores = validateBackup(parsed);

  if (mode === "replace") {
    const confirmed = window.confirm("Esto va a reemplazar todos los gastos, ingresos, recurrentes y pendientes guardados en este dispositivo. ¿Continuar?");
    if (!confirmed) {
      const button = form.querySelector('button[type="submit"]');
      if (button) button.disabled = false;
      return;
    }
    await replaceAllData(stores);
    toastMessage("Copia restaurada correctamente.");
  } else {
    const confirmed = window.confirm("Se van a incorporar los registros con identificadores nuevos. Los que ya existen no se duplicarán. ¿Continuar?");
    if (!confirmed) {
      const button = form.querySelector('button[type="submit"]');
      if (button) button.disabled = false;
      return;
    }
    const added = await mergeAllData(stores);
    const count = STORES.reduce((sum, name) => sum + added[name], 0);
    toastMessage(`Incorporación finalizada: ${count} registros nuevos.`);
  }
  form.reset();
  await render();
}

async function createRecurrent(form, isEdit = false) {
  const data = new FormData(form);
  const name = String(data.get("nombre") || "").trim();
  const type = String(data.get("tipoImporte"));
  const category = String(data.get("categoria") || "");
  const subcategory = String(data.get("subcategoria") || "");
  const day = Number(data.get("diaVencimiento"));
  const value = Number(data.get("importe"));

  if (!name) throw new Error("Ingresá un nombre para el pago.");
  if (!["fijo", "variable"].includes(type)) throw new Error("Seleccioná un tipo de importe válido.");
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error("El día de vencimiento debe estar entre 1 y 31.");
  if (type === "fijo" && (!Number.isFinite(value) || value <= 0)) throw new Error("Ingresá el importe habitual del pago.");
  if (category === "Obra" && !subcategory) throw new Error("Seleccioná una subcategoría de Obra.");

  const recurrents = await getAllRecords("recurrentes");
  const oldRecord = isEdit ? recurrents.find(item => item.id === form.dataset.id) : null;
  if (isEdit && !oldRecord) throw new Error("No encontramos la configuración que querés editar.");

  const record = {
    id: oldRecord?.id || makeId("recurrente"),
    nombre: name,
    tipoImporte: type,
    importe: type === "fijo" ? Math.round(value * 100) / 100 : null,
    diaVencimiento: day,
    categoria: category,
    subcategoria: category === "Obra" ? subcategory : "",
    descripcion: String(data.get("descripcion") || "").trim(),
    activo: oldRecord ? oldRecord.activo : true,
    activoDesde: oldRecord?.activoDesde || oldRecord?.creadoEn?.slice(0, 7) || currentMonth(),
    creadoEn: oldRecord?.creadoEn || new Date().toISOString(),
    actualizadoEn: isEdit ? new Date().toISOString() : undefined
  };
  await (isEdit ? updateRecord("recurrentes", record) : addRecord("recurrentes", record));
}

async function handleAction(button) {
  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === "toggle-amounts") {
    state.showAmounts = !state.showAmounts;
    await render();
  } else if (action === "new-expense") {
    changeView("gastos");
  } else if (action === "new-income") {
    changeView("ingresos");
  } else if (action === "retry") {
    await render();
  } else if (action === "edit-movement") {
    state.editingMovementId = id;
    await render();
  } else if (action === "cancel-edit-movement") {
    state.editingMovementId = null;
    await render();
  } else if (action === "delete-movement") {
    const type = button.dataset.kind;
    if (!window.confirm("¿Querés eliminar este movimiento? Esta acción no se puede deshacer.")) return;
    await deleteMovement(type === "gasto" ? "gastos" : "ingresos", id);
    state.editingMovementId = null;
    toastMessage("Movimiento eliminado.");
    await render();
  } else if (action === "clear-filters") {
    const type = button.dataset.kind;
    state.filters[type] = { desde: "", hasta: "", categoria: "" };
    await renderMovements(type);
  } else if (action === "clear-all-filters") {
    state.filters.todos = { desde: "", hasta: "", categoria: "", tipo: "" };
    await renderAllMovements();
  } else if (action === "edit-recurrent") {
    state.editingRecurrentId = id;
    state.payingPendingId = null;
    await render();
  } else if (action === "cancel-edit-recurrent") {
    state.editingRecurrentId = null;
    await render();
  } else if (action === "toggle-recurrent") {
    const all = await getAllRecords("recurrentes");
    const item = all.find(record => record.id === id);
    if (!item) throw new Error("No encontramos el gasto recurrente.");
    await updateRecord("recurrentes", {
      ...item,
      activo: !item.activo,
      activoDesde: item.activo ? (item.activoDesde || item.creadoEn?.slice(0, 7) || currentMonth()) : currentMonth(),
      actualizadoEn: new Date().toISOString()
    });
    toastMessage(item.activo ? "Gasto recurrente desactivado." : "Gasto recurrente activado.");
    await render();
  } else if (action === "delete-recurrent") {
    if (!window.confirm("¿Eliminar esta configuración recurrente? Los pagos ya registrados se conservarán; los pendientes sin pagar se quitarán.")) return;
    await deleteRecurrent(id);
    toastMessage("Configuración recurrente eliminada.");
    await render();
  } else if (action === "pay-pending") {
    state.view = "recurrentes";
    state.payingPendingId = id;
    state.editingRecurrentId = null;
    await render();
  } else if (action === "cancel-pay") {
    state.payingPendingId = null;
    await render();
  } else if (action === "export-json") {
    await exportJson();
  } else if (action === "export-csv") {
    await exportCsv();
  }
}

nav.forEach(button => button.addEventListener("click", () => changeView(button.dataset.view)));
settingsButton?.addEventListener("click", () => changeView("configuracion"));

screen.addEventListener("click", async event => {
  const actionButton = event.target.closest("[data-action]");
  const viewButton = event.target.closest("[data-view-link]");
  try {
    if (viewButton) {
      changeView(viewButton.dataset.viewLink);
      return;
    }
    if (actionButton) await handleAction(actionButton);
  } catch (error) {
    console.error(error);
    toastMessage(error.message || "No se pudo completar la operación.");
  }
});

screen.addEventListener("change", event => {
  const target = event.target;
  if (target.id === "month-picker" || target.id === "recurrent-month" || target.id === "summary-month") {
    state.month = target.value || currentMonth();
    render();
    return;
  }

  const form = target.closest("form");
  if (!form) return;

  if (target.name === "categoria") {
    const field = form.querySelector("[data-subcategory-field]");
    const select = field?.querySelector('[name="subcategoria"]');
    if (field && select) {
      const isWork = target.value === "Obra";
      field.hidden = !isWork;
      select.required = isWork;
      if (!isWork) select.value = "";
    }
  }

  if (target.name === "tipoImporte" && form.id === "recurrent-form") {
    const field = form.querySelector("[data-fixed-amount]");
    const input = field?.querySelector('[name="importe"]');
    const isFixed = target.value === "fijo";
    if (field && input) {
      field.hidden = !isFixed;
      input.required = isFixed;
      if (!isFixed) input.value = "";
    }
  }
});

screen.addEventListener("submit", async event => {
  const form = event.target;
  const formId = form.id;
  if (!["movement-form", "edit-movement-form", "history-filter", "all-history-filter", "recurrent-form", "pending-payment-form", "backup-import-form"].includes(formId)) return;
  event.preventDefault();

  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;

  try {
    if (formId === "movement-form" || formId === "edit-movement-form") {
      await saveMovement(form, formId === "edit-movement-form");
      state.editingMovementId = null;
      toastMessage(formId === "edit-movement-form" ? "Cambios guardados." : (form.dataset.kind === "gasto" ? "Gasto guardado." : "Ingreso guardado."));
      await render();
    } else if (formId === "history-filter") {
      const data = new FormData(form);
      state.filters[form.dataset.kind] = {
        desde: String(data.get("desde") || ""),
        hasta: String(data.get("hasta") || ""),
        categoria: String(data.get("categoria") || "")
      };
      if (state.filters[form.dataset.kind].desde && state.filters[form.dataset.kind].hasta &&
          state.filters[form.dataset.kind].desde > state.filters[form.dataset.kind].hasta) {
        throw new Error("La fecha inicial no puede ser posterior a la fecha final.");
      }
      await renderMovements(form.dataset.kind);
    } else if (formId === "all-history-filter") {
      const data = new FormData(form);
      const filters = {
        desde: String(data.get("desde") || ""),
        hasta: String(data.get("hasta") || ""),
        tipo: String(data.get("tipo") || ""),
        categoria: String(data.get("categoria") || "")
      };
      if (filters.desde && filters.hasta && filters.desde > filters.hasta) {
        throw new Error("La fecha inicial no puede ser posterior a la fecha final.");
      }
      state.filters.todos = filters;
      await renderAllMovements();
    } else if (formId === "recurrent-form") {
      const isEdit = Boolean(form.dataset.id);
      await createRecurrent(form, isEdit);
      state.editingRecurrentId = null;
      toastMessage(isEdit ? "Configuración actualizada." : "Gasto recurrente agregado.");
      await render();
    } else if (formId === "pending-payment-form") {
      const data = new FormData(form);
      const value = Number(data.get("importe"));
      if (!Number.isFinite(value) || value <= 0) throw new Error("Ingresá el importe efectivamente pagado.");
      const pendingId = form.dataset.id;
      const pendings = await getAllRecords("pendientes");
      const pending = pendings.find(item => item.id === pendingId && item.estado === "pendiente");
      if (!pending) throw new Error("Este pago ya no está pendiente.");

      const payment = {
        id: makeId("gasto"),
        fecha: String(data.get("fecha")),
        importe: Math.round(value * 100) / 100,
        categoria: pending.categoria,
        subcategoria: pending.subcategoria || "",
        descripcion: String(data.get("descripcion") || pending.nombre).trim(),
        recurrenteId: pending.recurrenteId,
        pendienteId: pending.id,
        creadoEn: new Date().toISOString()
      };
      await payPending(pending.id, payment);
      state.payingPendingId = null;
      toastMessage("Pago registrado como gasto.");
      await render();
    } else if (formId === "backup-import-form") {
      await importBackup(form);
    }
  } catch (error) {
    console.error(error);
    toastMessage(error.message || "No se pudo completar la operación.");
    if (submitButton) submitButton.disabled = false;
  }
});

render();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(error => console.warn("Service Worker:", error));
  });
}
