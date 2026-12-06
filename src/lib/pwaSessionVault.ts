import type { AllowlistMember, ProjectRecord, SessionUser, TaskRecord } from '../types/contract';

const DB_NAME = 'hikmahku_pwa_vault_v1';
const DB_VERSION = 1;
const STORE_SESSION = 'session';
const STORE_CACHE = 'workspace_cache';
const SESSION_KEY = 'active_device_session';
const CACHE_KEY = 'latest_workspace';

export interface VaultSessionRecord {
  token: string;
  user: SessionUser;
  savedAt: string;
}

export interface VaultWorkspaceCache {
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  team: AllowlistMember[];
  savedAt: string;
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SESSION)) {
          db.createObjectStore(STORE_SESSION);
        }
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveVaultSession(token: string, user: SessionUser): Promise<void> {
  if (!token || token.startsWith('guest-preview-')) return;
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SESSION, 'readwrite');
      const store = tx.objectStore(STORE_SESSION);
      const record: VaultSessionRecord = {
        token,
        user,
        savedAt: new Date().toISOString()
      };
      store.put(record, SESSION_KEY);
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

export async function loadVaultSession(): Promise<VaultSessionRecord | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SESSION, 'readonly');
      const store = tx.objectStore(STORE_SESSION);
      const req = store.get(SESSION_KEY);
      req.onsuccess = () => {
        const val = req.result as VaultSessionRecord | undefined;
        db.close();
        if (val && typeof val.token === 'string' && val.token && val.user?.email) {
          resolve(val);
        } else {
          resolve(null);
        }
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

export async function clearVaultSession(): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_SESSION, STORE_CACHE], 'readwrite');
      tx.objectStore(STORE_SESSION).delete(SESSION_KEY);
      tx.objectStore(STORE_CACHE).delete(CACHE_KEY);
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

export async function saveVaultWorkspaceCache(data: {
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  team: AllowlistMember[];
}): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      const record: VaultWorkspaceCache = {
        projects: data.projects,
        tasks: data.tasks,
        team: data.team,
        savedAt: new Date().toISOString()
      };
      tx.objectStore(STORE_CACHE).put(record, CACHE_KEY);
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

export async function loadVaultWorkspaceCache(): Promise<VaultWorkspaceCache | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get(CACHE_KEY);
      req.onsuccess = () => {
        const val = req.result as VaultWorkspaceCache | undefined;
        db.close();
        resolve(val || null);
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
