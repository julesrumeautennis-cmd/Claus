const database = new Promise((resolve, reject) => {
  const request = indexedDB.open('noel-2026-carnet', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('carnets');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
export async function readMeal() {
  const db = await database;
  return new Promise((resolve, reject) => {
    const request = db.transaction('carnets').objectStore('carnets').get('repas');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function saveMeal(next, previousRevision) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('carnets', 'readwrite');
    const store = transaction.objectStore('carnets'),
      read = store.get('repas');
    let conflict = false;
    read.onsuccess = () => {
      if ((read.result?.revision ?? 0) !== previousRevision) {
        conflict = true;
        transaction.abort();
        return;
      }
      if (next) store.put({ ...next, revision: previousRevision + 1 }, 'repas');
      else store.delete('repas');
    };
    transaction.oncomplete = resolve;
    transaction.onabort = () =>
      reject(
        new Error(
          conflict
            ? 'Le carnet a changé dans un autre onglet. Rechargez la page.'
            : 'Enregistrement impossible. Vérifiez l’espace disponible.',
        ),
      );
    transaction.onerror = () => reject(transaction.error);
  });
}
