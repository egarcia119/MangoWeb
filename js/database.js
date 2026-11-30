const DB_NAME = "mango-finanzas";
const DB_VERSION = 1;
const STORES = ["gastos", "ingresos", "recurrentes", "pendientes"];
let dbPromise;

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("Este navegador no permite guardar datos localmente."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: "id" });
          if (name === "gastos" || name === "ingresos") store.createIndex("fecha", "fecha");
          if (name === "pendientes") store.createIndex("periodo", "periodo");
        }
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); dbPromise = undefined; };
      resolve(db);
    };
    request.onerror = () => { dbPromise = undefined; reject(request.error || new Error("No se pudo abrir el almacenamiento local.")); };
    request.onblocked = () => reject(new Error("Cerrá otras pestañas de Mango y volvé a intentar."));
  });
  return dbPromise;
}

export async function addRecord(storeName, record) {
  if (!STORES.includes(storeName)) throw new Error("Tipo de registro no válido.");
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).add(record);
    tx.oncomplete = () => resolve(record.id);
    tx.onerror = () => reject(tx.error || new Error("No se pudo guardar el registro."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló el guardado."));
  });
}

export async function getAllRecords(storeName) {
  if (!STORES.includes(storeName)) throw new Error("Tipo de registro no válido.");
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("No se pudieron leer los registros."));
  });
}

export async function getMovements() {
  const [gastos, ingresos] = await Promise.all([getAllRecords("gastos"), getAllRecords("ingresos")]);
  return [
    ...gastos.map(item => ({ ...item, tipo: "gasto" })),
    ...ingresos.map(item => ({ ...item, tipo: "ingreso" }))
  ].sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creadoEn).localeCompare(String(a.creadoEn)));
}