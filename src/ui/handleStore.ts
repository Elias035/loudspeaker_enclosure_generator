/*
 * File handles kept between sessions (Chrome and Edge): one IndexedDB store, one handle per key
 * ('basis': the linked .vxe file; 'driverDb': VituixCAD's driver database).
 */

const DB = 'enclosure-generator';
const STORE = 'handles';

function store<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = op(open.result.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}

export const saveHandle = (key: string, h: FileSystemFileHandle) => store('readwrite', (s) => s.put(h, key));
export const loadHandle = (key: string) => store<FileSystemFileHandle | undefined>('readonly', (s) => s.get(key));
