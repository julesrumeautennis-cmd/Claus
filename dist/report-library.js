import { digest } from './session.js';

let connection;
function openLibrary() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open('claus-rapports', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('reports');
        request.result.createObjectStore('cards', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      connection = undefined;
      throw error;
    });
  }
  return connection;
}

async function run(stores, mode, action) {
  const db = await openLibrary();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = action(tx);
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveReport(result) {
  const { story, names, refs, lecture } = result;
  const report = { story, names, refs, lecture };
  // Older sessions have no ID. Duplicating a tab must import their result only once.
  const id = result.reportId || await digest(JSON.stringify(report));
  await run(['cards', 'reports'], 'readwrite', (tx) => {
    const cards = tx.objectStore('cards');
    const existing = cards.getKey(id);
    existing.onsuccess = () => {
      if (existing.result !== undefined) return;
      cards.add({ id, title: story.title, guests: Object.values(names), savedAt: Date.now() });
      tx.objectStore('reports').add(report, id);
    };
  });
  return id;
}
export async function listReports() {
  const cards = await run('cards', 'readonly', (tx) => tx.objectStore('cards').getAll());
  return cards.sort((a, b) => b.savedAt - a.savedAt || b.id.localeCompare(a.id));
}
export const getReport = (id) =>
  run('reports', 'readonly', (tx) => tx.objectStore('reports').get(id));
export const deleteReport = (id) => run(['cards', 'reports'], 'readwrite', (tx) => {
  tx.objectStore('cards').delete(id);
  tx.objectStore('reports').delete(id);
});
