// The decryption key lives in this tab's sessionStorage. A closed session leaves only ciphertext.
let connection, sessionKey;
const expiry = 7 * 24 * 60 * 60 * 1000;
async function encryptionKey() {
  if (!sessionKey)
    sessionKey = (async () => {
      const stored = sessionStorage.getItem('claus-archive-key');
      if (stored)
        return crypto.subtle.importKey('jwk', JSON.parse(stored), 'AES-GCM', false, [
          'encrypt',
          'decrypt',
        ]);
      const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
        'encrypt',
        'decrypt',
      ]);
      sessionStorage.setItem(
        'claus-archive-key',
        JSON.stringify(await crypto.subtle.exportKey('jwk', key)),
      );
      return key;
    })();
  return sessionKey;
}
function database() {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open('claus-transcriptions', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('archives');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  return connection;
}
async function transaction(mode, action) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('archives', mode);
    const request = action(tx.objectStore('archives'));
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
export async function saveArchive(source) {
  const key = await encryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(JSON.stringify(source.messages));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  await transaction('readwrite', (store) =>
    store.put({ iv, data, expires: Date.now() + expiry }, source.id),
  );
}
export async function restoreArchive(source) {
  const record = await transaction('readonly', (store) => store.get(source.id));
  if (!record || record.expires <= Date.now()) return;
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: record.iv },
    await encryptionKey(),
    record.data,
  );
  source.messages = JSON.parse(new TextDecoder().decode(bytes));
}
export const discardArchive = (id) => transaction('readwrite', (store) => store.delete(id));
export const pruneArchives = () =>
  transaction('readwrite', (store) => {
    const cursor = store.openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (row) {
        if (row.value.expires <= Date.now()) row.delete();
        row.continue();
      }
    };
  });
