const DB_NAME = "mango-finanzas";
const DB_VERSION = 1;
export const STORES = ["gastos", "ingresos", "recurrentes", "pendientes"];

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
      db.onversionchange = () => {
        db.close();
        dbPromise = undefined;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = undefined;
      reject(request.error || new Error("No se pudo abrir el almacenamiento local."));
    };
    request.onblocked = () => reject(new Error("Cerrá otras pestañas de Mango y volvé a intentar."));
  });

  return dbPromise;
}

function validateStore(storeName) {
  if (!STORES.includes(storeName)) throw new Error("Tipo de registro no válido.");
}

export async function addRecord(storeName, record) {
  validateStore(storeName);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).add(record);
    tx.oncomplete = () => resolve(record.id);
    tx.onerror = () => reject(tx.error || new Error("No se pudo guardar el registro."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló el guardado."));
  });
}

export async function updateRecord(storeName, record) {
  validateStore(storeName);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve(record.id);
    tx.onerror = () => reject(tx.error || new Error("No se pudo actualizar el registro."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló la actualización."));
  });
}

export async function deleteRecord(storeName, id) {
  validateStore(storeName);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error("No se pudo eliminar el registro."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló la eliminación."));
  });
}

export async function deleteMovement(storeName, id) {
  validateStore(storeName);
  if (storeName !== "gastos") return deleteRecord(storeName, id);

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["gastos", "pendientes", "recurrentes"], "readwrite");
    const expenseStore = tx.objectStore("gastos");
    const pendingStore = tx.objectStore("pendientes");
    const recurrentStore = tx.objectStore("recurrentes");
    const expenseRequest = expenseStore.get(id);

    expenseRequest.onsuccess = () => {
      const expense = expenseRequest.result;
      expenseStore.delete(id);
      if (!expense?.pendienteId) return;

      const pendingRequest = pendingStore.get(expense.pendienteId);
      pendingRequest.onsuccess = () => {
        const pending = pendingRequest.result;
        if (!pending) return;

        const recurrentRequest = recurrentStore.get(pending.recurrenteId);
        recurrentRequest.onsuccess = () => {
          if (recurrentRequest.result) {
            pendingStore.put({
              ...pending,
              estado: "pendiente",
              importe: pending.importePrevisto ?? null,
              fechaPago: null,
              pagadoEn: null,
              movimientoId: null
            });
          } else {
            pendingStore.delete(pending.id);
          }
        };
      };
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error("No se pudo eliminar el movimiento."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló la eliminación."));
  });
}

export async function updateMovement(storeName, record) {
  validateStore(storeName);
  if (storeName !== "gastos") return updateRecord(storeName, record);

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["gastos", "pendientes"], "readwrite");
    const expenseStore = tx.objectStore("gastos");
    const pendingStore = tx.objectStore("pendientes");
    const oldRequest = expenseStore.get(record.id);

    oldRequest.onsuccess = () => {
      const oldRecord = oldRequest.result;
      expenseStore.put(record);
      if (!oldRecord?.pendienteId) return;

      const pendingRequest = pendingStore.get(oldRecord.pendienteId);
      pendingRequest.onsuccess = () => {
        const pending = pendingRequest.result;
        if (!pending || pending.estado !== "pagado") return;
        pendingStore.put({
          ...pending,
          importe: record.importe,
          fechaPago: record.fecha,
          actualizadoEn: new Date().toISOString()
        });
      };
    };

    tx.oncomplete = () => resolve(record.id);
    tx.onerror = () => reject(tx.error || new Error("No se pudo actualizar el movimiento."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló la actualización."));
  });
}

export async function getAllRecords(storeName) {
  validateStore(storeName);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("No se pudieron leer los registros."));
  });
}

export async function getMovements() {
  const [gastos, ingresos] = await Promise.all([
    getAllRecords("gastos"),
    getAllRecords("ingresos")
  ]);
  return [
    ...gastos.map(item => ({ ...item, tipo: "gasto" })),
    ...ingresos.map(item => ({ ...item, tipo: "ingreso" }))
  ].sort((a, b) =>
    String(b.fecha).localeCompare(String(a.fecha)) ||
    String(b.creadoEn).localeCompare(String(a.creadoEn))
  );
}

export async function payPending(pendingId, payment) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let failure = null;
    const tx = db.transaction(["pendientes", "gastos"], "readwrite");
    const pendingStore = tx.objectStore("pendientes");
    const request = pendingStore.get(pendingId);

    request.onsuccess = () => {
      const pending = request.result;
      if (!pending || pending.estado !== "pendiente") {
        failure = new Error("Este pendiente ya no está disponible para pagar.");
        tx.abort();
        return;
      }
      tx.objectStore("gastos").add(payment);
      pendingStore.put({
        ...pending,
        estado: "pagado",
        importe: payment.importe,
        importePrevisto: pending.importePrevisto ?? pending.importe ?? null,
        pagadoEn: payment.creadoEn,
        fechaPago: payment.fecha,
        movimientoId: payment.id
      });
    };

    tx.oncomplete = () => resolve(payment);
    tx.onerror = () => reject(failure || tx.error || new Error("No se pudo registrar el pago."));
    tx.onabort = () => reject(failure || tx.error || new Error("Se canceló el pago."));
  });
}

export async function deleteRecurrent(recurrentId) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["recurrentes", "pendientes"], "readwrite");
    const pendingStore = tx.objectStore("pendientes");
    const request = pendingStore.getAll();

    request.onsuccess = () => {
      for (const pending of request.result || []) {
        if (pending.recurrenteId === recurrentId && pending.estado !== "pagado") {
          pendingStore.delete(pending.id);
        }
      }
      tx.objectStore("recurrentes").delete(recurrentId);
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error("No se pudo eliminar el recurrente."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló la eliminación."));
  });
}

export async function getAllData() {
  const entries = await Promise.all(STORES.map(async name => [name, await getAllRecords(name)]));
  return Object.fromEntries(entries);
}

export async function replaceAllData(data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, "readwrite");
    for (const name of STORES) {
      const store = tx.objectStore(name);
      store.clear();
      for (const record of data[name]) store.put(record);
    }
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error("No se pudo restaurar la copia."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló la restauración."));
  });
}

export async function mergeAllData(data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, "readwrite");
    const added = Object.fromEntries(STORES.map(name => [name, 0]));

    for (const name of STORES) {
      const store = tx.objectStore(name);
      const request = store.getAll();
      request.onsuccess = () => {
        const knownIds = new Set((request.result || []).map(record => record.id));
        for (const record of data[name]) {
          if (knownIds.has(record.id)) continue;
          knownIds.add(record.id);
          store.put(record);
          added[name] += 1;
        }
      };
    }

    tx.oncomplete = () => resolve(added);
    tx.onerror = () => reject(tx.error || new Error("No se pudo incorporar la copia."));
    tx.onabort = () => reject(tx.error || new Error("Se canceló la incorporación."));
  });
}
