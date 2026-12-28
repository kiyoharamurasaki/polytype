import { migrateStoredSettings } from "./settings.js";

const sessionKey = "polytype.session.v1";
const databaseName = "polytype.local.v1";

export function loadSession() {
  try {
    const session = JSON.parse(localStorage.getItem(sessionKey)) ?? {};
    const migrate = input => migrateStoredSettings(input, session.noteGapUnit);
    return {
      ...session,
      settings: migrate(session.settings),
      styleBaseline: migrate(session.styleBaseline),
      importedStyle: session.importedStyle && { ...session.importedStyle, baseline: migrate(session.importedStyle.baseline) },
    };
  } catch {
    return {};
  }
}

export function saveSession(value) {
  try {
    localStorage.setItem(sessionKey, JSON.stringify({ ...value, noteGapUnit: "pt" }));
    return true;
  } catch {
    return false;
  }
}

function imageTransaction(mode, operation) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("documents");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      try {
        const tx = database.transaction("documents", mode);
        const output = operation(tx.objectStore("documents"));
        tx.oncomplete = () => { database.close(); resolve(output?.result); };
        tx.onabort = () => { database.close(); reject(tx.error); };
      } catch (error) {
        database.close();
        reject(error);
      }
    };
  });
}

export async function readImages(id) {
  if (!id) return new Map();
  try {
    const entries = await imageTransaction("readonly", store => store.get(id));
    return new Map(entries ?? []);
  } catch {
    return new Map();
  }
}

export async function writeImages(id, files) {
  try {
    await imageTransaction("readwrite", store => store.put([...files], id));
    return true;
  } catch {
    return false;
  }
}

export async function deleteImages(id) {
  if (!id) return true;
  try {
    await imageTransaction("readwrite", store => {
      store.delete(["handle", id]);
      return store.delete(id);
    });
    return true;
  } catch {
    return false;
  }
}

export async function readManuscriptHandle(id) {
  try {
    return await imageTransaction("readonly", store => store.get(["handle", id]));
  } catch {
    return undefined;
  }
}

export async function writeManuscriptHandle(id, handle) {
  try {
    await imageTransaction("readwrite", store => store.put(handle, ["handle", id]));
  } catch {
    // The handle can still be reused while this window is open.
  }
}

export async function clearImages() {
  try {
    await imageTransaction("readwrite", store => store.clear());
    return true;
  } catch {
    return false;
  }
}
