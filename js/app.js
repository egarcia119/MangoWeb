import { addRecord, getAllRecords, getMovements } from "./database.js";

const GASTOS = ["Servicios","Víveres","Obra","Transporte","Salud","Hogar","Ropa","Ocio","Actividades","Otros"];
const OBRA = ["Albañil","Conducción técnica","Corralón","Instalación","Parquización","Impuesto","Otra"];
const INGRESOS = ["Sueldo","Trabajo independiente","Otros"];
const screen = document.querySelector("#screen");
const toast = document.querySelector("#toast");
const nav = [...document.querySelectorAll("[data-view]")];
const state = { view:"inicio", showAmounts:false, month:currentMonth() };
let toastTimer;

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function money(value) {
  return new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value)||0);
}
function amount(value) { return state.showAmounts ? money(value) : "••••••"; }
function dateText(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "Fecha no disponible";
  const [y,m,d] = value.split("-");
  return `${d}/${m}/${y}`;
}
function heading(kicker,title,subtitle) {
  return `<div class="page-heading"><div><p class="eyebrow">${escapeHtml(kicker)}</p><h1>${escapeHtml(title)}</h1><p class="subtitle">${escapeHtml(subtitle)}</p></div></div>`;
}
function empty(title,description) {
  return `<div class="empty-state"><strong>${escapeHtml(title)}</strong>${escapeHtml(description)}</div>`;
}
function movementRow(item,masked=false) {
  const details = [item.categoria,item.subcategoria,item.descripcion].filter(Boolean).join(" · ");
  const sign = item.tipo === "ingreso" ? "+" : "−";
  return `<div class="movement-row"><div class="movement-main"><div class="movement-title">${escapeHtml(item.descripcion || item.categoria)}</div><div class="movement-meta">${dateText(item.fecha)} · ${escapeHtml(details)}</div></div><div class="movement-amount ${item.tipo === "ingreso" ? "income" : ""}">${masked ? "••••••" : sign+money(item.importe)}</div></div>`;
}
function updateNav() {
  nav.forEach(button => {
    const active = button.dataset.view === state.view;
    button.classList.toggle("is-active",active);
    if (active) button.setAttribute("aria-current","page"); else button.removeAttribute("aria-current");
  });
}
function toastMessage(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"),2600);
}
async function renderHome() {
  const movements = await getMovements();
  const monthItems = movements.filter(item => item.fecha?.startsWith(state.month));
  const gastos = monthItems.filter(item => item.tipo === "gasto").reduce((sum,item)=>sum+Number(item.importe),0);
  const ingresos = monthItems.filter(item => item.tipo === "ingreso").reduce((sum,item)=>sum+Number(item.importe),0);
  screen.innerHTML = `
    ${heading("Tu economía cotidiana","Hola, ¿cómo vienen esos mangos?","Un vistazo a tus movimientos y al balance del mes.")}
    <div class="month-row">
      <div class="month-control"><label for="month-picker">Período</label><input id="month-picker" type="month" value="${state.month}"></div>
      <button class="amount-toggle" type="button" data-action="toggle-amounts" aria-pressed="${state.showAmounts}">${state.showAmounts?"Ocultar importes":"Mostrar importes"}</button>
    </div>
    <section class="metrics-grid" aria-label="Balance del período">
      <article class="metric-card"><span class="metric-label">Ingresos</span><strong class="metric-value">${amount(ingresos)}</strong></article>
      <article class="metric-card"><span class="metric-label">Gastos</span><strong class="metric-value">${amount(gastos)}</strong></article>
      <article class="metric-card balance"><span class="metric-label">Disponible</span><strong class="metric-value">${amount(ingresos-gastos)}</strong></article>
    </section>
    <div class="quick-actions"><button class="button" type="button" data-action="new-expense">+ Anotar gasto</button><button class="button secondary" type="button" data-action="new-income">+ Registrar ingreso</button></div>
    <section class="panel"><div class="section-heading"><h2>Pagos pendientes</h2><button class="text-button" type="button" data-view-link="recurrentes">Ver recurrentes</button></div>${empty("Todavía no hay pagos pendientes","La gestión de pagos recurrentes se incorpora en la siguiente etapa.")}</section>
    <section class="panel"><div class="section-heading"><h2>Últimos movimientos</h2><button class="text-button" type="button" data-view-link="gastos">Ver gastos</button></div><div class="movement-list">${movements.length?movements.slice(0,5).map(item=>movementRow(item,!state.showAmounts)).join(""):empty("Todavía no hay movimientos","Cuando registres un gasto o ingreso, aparecerá acá.")}</div></section>`;
}
function movementForm(kind) {
  const expense = kind === "gasto";
  const categories = expense ? GASTOS : INGRESOS;
  return `<section class="panel"><h2>${expense?"Nuevo gasto":"Nuevo ingreso"}</h2>
    <form id="movement-form" data-kind="${kind}"><div class="form-grid">
      <div class="field"><label for="date">Fecha</label><input id="date" name="fecha" type="date" value="${today()}" required></div>
      <div class="field"><label for="amount">Importe (ARS)</label><input id="amount" name="importe" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0,00" required></div>
      <div class="field ${expense?"":"full-width"}"><label for="category">Categoría</label><select id="category" name="categoria" required><option value="">Seleccionar categoría</option>${categories.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}</select></div>
      ${expense?`<div class="field" id="subcategory-field" hidden><label for="subcategory">Subcategoría de Obra</label><select id="subcategory" name="subcategoria"><option value="">Seleccionar subcategoría</option>${OBRA.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}</select></div>`:""}
      <div class="field full-width"><label for="description">Descripción <span class="field-hint">(opcional)</span></label><input id="description" name="descripcion" type="text" maxlength="120" placeholder="Agregar un detalle"></div>
      <div class="form-actions"><button class="button" type="submit">Guardar ${expense?"gasto":"ingreso"}</button></div>
    </div></form></section>`;
}
async function renderMovements(kind) {
  const expense = kind === "gasto";
  const items = await getAllRecords(expense?"gastos":"ingresos");
  items.sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)) || String(b.creadoEn).localeCompare(String(a.creadoEn)));
  const typed = items.map(item=>({...item,tipo:kind}));
  screen.innerHTML = `${heading("Registro",expense?"Gastos":"Ingresos",expense?"Anotá tus consumos y pagos del día a día.":"Registrá el dinero que entra.")}
    ${movementForm(kind)}
    <section class="panel"><div class="section-heading"><h2>Movimientos registrados</h2><span class="movement-meta">${items.length} ${items.length===1?"registro":"registros"}</span></div><div class="movement-list">${typed.length?typed.map(item=>movementRow(item)).join(""):empty("Aún no registraste movimientos","El primer registro que guardes va a aparecer en esta lista.")}</div></section>`;
}
function renderPlaceholder(view) {
  const recurrentes = view === "recurrentes";
  screen.innerHTML = `${heading(recurrentes?"Organización":"Análisis",recurrentes?"Pagos recurrentes":"Resumen",recurrentes?"Servicios y compromisos que se repiten mes a mes.":"Una lectura ordenada de tus ingresos y gastos.")}
    <section class="panel placeholder-panel"><div class="placeholder-symbol" aria-hidden="true">${recurrentes?"↻":"▥"}</div><h2>${recurrentes?"Esta sección se desarrolla en la próxima etapa":"El resumen mensual llega en la próxima etapa"}</h2><p class="subtitle">${recurrentes?"Acá vas a configurar pagos fijos o variables, revisar vencimientos y marcar pagos realizados.":"Vamos a incorporar totales por categoría, desglose de Obra y análisis mensual."}</p></section>`;
}
async function render() {
  updateNav();
  try {
    if (state.view==="inicio") await renderHome();
    else if (state.view==="gastos") await renderMovements("gasto");
    else if (state.view==="ingresos") await renderMovements("ingreso");
    else renderPlaceholder(state.view);
  } catch(error) {
    console.error(error);
    screen.innerHTML = `<section class="panel placeholder-panel"><h2>No pudimos abrir tus datos</h2><p class="subtitle">${escapeHtml(error.message||"Ocurrió un error inesperado.")}</p><button class="button" data-action="retry" type="button">Volver a intentar</button></section>`;
  }
}
function changeView(view) {
  state.view=view;
  render();
  window.scrollTo({top:0,behavior:"smooth"});
}
nav.forEach(button=>button.addEventListener("click",()=>changeView(button.dataset.view)));
screen.addEventListener("click",async event=>{
  const action=event.target.closest("[data-action]");
  const link=event.target.closest("[data-view-link]");
  if (link) return changeView(link.dataset.viewLink);
  if (!action) return;
  if (action.dataset.action==="toggle-amounts") { state.showAmounts=!state.showAmounts; await render(); }
  if (action.dataset.action==="new-expense") { changeView("gastos"); }
  if (action.dataset.action==="new-income") { changeView("ingresos"); }
  if (action.dataset.action==="retry") await render();
});
screen.addEventListener("change",event=>{
  if (event.target.id==="month-picker") { state.month=event.target.value||currentMonth(); render(); }
  if (event.target.id==="category") {
    const field=document.querySelector("#subcategory-field");
    const select=document.querySelector("#subcategory");
    if (field && select) { const isWork=event.target.value==="Obra"; field.hidden=!isWork; select.required=isWork; if(!isWork) select.value=""; }
  }
});
screen.addEventListener("submit",async event=>{
  if(event.target.id!=="movement-form") return;
  event.preventDefault();
  const form=event.target;
  const data=new FormData(form);
  const kind=form.dataset.kind;
  const value=Number(data.get("importe"));
  if(!Number.isFinite(value)||value<=0) return toastMessage("Ingresá un importe mayor que cero.");
  if(kind==="gasto"&&data.get("categoria")==="Obra"&&!data.get("subcategoria")) return toastMessage("Seleccioná una subcategoría de Obra.");
  const record={
    id:globalThis.crypto?.randomUUID?.() || `mango-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    fecha:String(data.get("fecha")),
    importe:Math.round(value*100)/100,
    categoria:String(data.get("categoria")),
    subcategoria:String(data.get("subcategoria")||""),
    descripcion:String(data.get("descripcion")||"").trim(),
    creadoEn:new Date().toISOString()
  };
  const button=form.querySelector('button[type="submit"]');
  button.disabled=true;
  try {
    await addRecord(kind==="gasto"?"gastos":"ingresos",record);
    toastMessage(kind==="gasto"?"Gasto guardado.":"Ingreso guardado.");
    await render();
  } catch(error) {
    console.error(error);
    toastMessage(error.message||"No se pudo guardar el movimiento.");
    button.disabled=false;
  }
});
render();
if("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(error=>console.warn("Service Worker:",error)));
}