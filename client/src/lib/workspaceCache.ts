export type WorkspaceSnapshot =
  | {
      kind: "sample";
      sampleId: "telco" | "retail" | "bank";
      modelTrained?: boolean;
      updatedAt: number;
    }
  | {
      kind: "upload";
      fileName: string;
      contentType: string;
      payloadBase64: string;
      payloadEncoding: "base64" | "gzip-base64";
      mapping: Record<string, string>;
      modelTrained?: boolean;
      updatedAt: number;
    };

const DB_NAME = "velora_portfolio_workspace";
const STORE_NAME = "workspace";
const ACTIVE_KEY = "active";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveWorkspaceSnapshot(snapshot: WorkspaceSnapshot): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(snapshot, ACTIVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadWorkspaceSnapshot(): Promise<WorkspaceSnapshot | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
      req.onsuccess = () => {
        const val = (req.result as WorkspaceSnapshot | undefined) ?? null;
        db.close();
        resolve(val);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function updateWorkspaceModelTrained(modelTrained: boolean): Promise<void> {
  const current = await loadWorkspaceSnapshot();
  if (!current) return;
  await saveWorkspaceSnapshot({ ...current, modelTrained, updatedAt: Date.now() });
}

export async function clearWorkspaceSnapshot(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(ACTIVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
