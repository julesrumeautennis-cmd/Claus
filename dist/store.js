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
