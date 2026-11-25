/* ═══════════════════════════════
   db.js — IndexedDB 封裝 (血糖記錄本)
═══════════════════════════════ */
const DB = (() => {
  const DB_NAME = 'BloodSugarDB';
  const DB_VER  = 1;
  let _db = null;

  function open() {
    return new Promise((resolve, reject) => {
      if (_db) return resolve(_db);
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = e => {
        const db = e.target.result;

        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('blood_sugar')) {
          const bs = db.createObjectStore('blood_sugar', { keyPath: 'id', autoIncrement: true });
          bs.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains('insulin')) {
          const ins = db.createObjectStore('insulin', { keyPath: 'id', autoIncrement: true });
          ins.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains('medications')) {
          const med = db.createObjectStore('medications', { keyPath: 'id', autoIncrement: true });
          med.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains('doctor_visits')) {
          const vis = db.createObjectStore('doctor_visits', { keyPath: 'id', autoIncrement: true });
          vis.createIndex('visit_date', 'visit_date', { unique: false });
        }
      };
      req.onsuccess = e => { _db = e.target.result; resolve(_db); };
      req.onerror   = e => reject(e.target.error);
    });
  }

  async function getAll(store, indexName, range) {
    await open();
    return new Promise((resolve, reject) => {
      const s = _db.transaction(store, 'readonly').objectStore(store);
      const req = (indexName && range !== undefined)
        ? s.index(indexName).getAll(range)
        : s.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror   = e => reject(e.target.error);
    });
  }

  async function get(store, id) {
    await open();
    return new Promise((resolve, reject) => {
      const req = _db.transaction(store, 'readonly').objectStore(store).get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror   = e => reject(e.target.error);
    });
  }

  async function save(store, record) {
    await open();
    record.updated = Date.now();
    if (!record.created) record.created = Date.now();
    return new Promise((resolve, reject) => {
      const s = _db.transaction(store, 'readwrite').objectStore(store);
      const isNew = !record.id;
      if (isNew) delete record.id;
      const req = isNew ? s.add(record) : s.put(record);
      req.onsuccess = () => { record.id = req.result; resolve(record); };
      req.onerror   = e => reject(e.target.error);
    });
  }

  async function remove(store, id) {
    await open();
    return new Promise((resolve, reject) => {
      const req = _db.transaction(store, 'readwrite').objectStore(store).delete(id);
      req.onsuccess = () => resolve();
      req.onerror   = e => reject(e.target.error);
    });
  }

  return { open, getAll, get, save, remove };
})();
