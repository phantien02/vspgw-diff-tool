// src/llm/db.js
const DB_NAME = 'vspgw-llm-db';
const DB_VERSION = 1;

let _db = null;

export function openDB() {
  if (_db) return Promise.resolve(_db);

  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;

      // Settings — single record store
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }

      // Knowledge chunks — many records, indexed by system_type
      if (!db.objectStoreNames.contains('knowledge_chunks')) {
        const store = db.createObjectStore('knowledge_chunks', {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('by_system_type', 'system_type', { unique: false });
      }
    };

    req.onsuccess = (e) => {
      _db = e.target.result;
      resolve(_db);
    };

    req.onerror = () => reject(req.error);
  });
}

/** Save or replace the single settings record. */
export async function saveSettings(settings) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readwrite');
    tx.objectStore('settings').put({ id: 'config', ...settings });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

/** Load settings. Returns null if not yet configured. */
export async function loadSettings() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('settings').objectStore('settings').get('config');
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Save an array of chunk objects for a system type.
 * Each chunk: { system_type, source_file, chunk_index, text, vector: Float32Array }
 */
export async function saveChunks(chunks) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('knowledge_chunks', 'readwrite');
    const store = tx.objectStore('knowledge_chunks');
    chunks.forEach(c => store.add(c));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

/** Retrieve all chunks for a given system_type. */
export async function getChunksBySystemType(system_type) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db
      .transaction('knowledge_chunks')
      .objectStore('knowledge_chunks')
      .index('by_system_type')
      .getAll(system_type);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Delete all chunks for a given system_type. */
export async function deleteChunksBySystemType(system_type) {
  const db = await openDB();
  const chunks = await getChunksBySystemType(system_type);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('knowledge_chunks', 'readwrite');
    const store = tx.objectStore('knowledge_chunks');
    chunks.forEach(c => store.delete(c.id));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

/** Count chunks per system type. Returns { [system_type]: count } */
export async function countChunksPerSystemType() {
  const db = await openDB();
  const all = await new Promise((resolve, reject) => {
    const req = db.transaction('knowledge_chunks').objectStore('knowledge_chunks').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const counts = {};
  all.forEach(c => {
    counts[c.system_type] = (counts[c.system_type] || 0) + 1;
  });
  return counts;
}
