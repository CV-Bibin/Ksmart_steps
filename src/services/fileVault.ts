import {
  AuthUserProfile,
  ImportantFileCategory,
  ImportantFileRecord,
} from '../types/ksmart';
import {
  deleteImportantFileFromFirebase,
  listImportantFilesFromFirebase,
  uploadImportantFileToFirebase,
} from './firebase';

const DB_NAME = 'ksmart_important_files_db_v1';
const STORE_META = 'file_meta';
const STORE_BLOBS = 'file_blobs';

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveImportantFile(
  user: AuthUserProfile,
  file: File,
  category: ImportantFileCategory,
  notes: string
): Promise<ImportantFileRecord> {
  const id = `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const baseRecord: ImportantFileRecord = {
    id,
    name: file.name,
    sizeBytes: file.size,
    mimeType: file.type || 'application/octet-stream',
    category,
    notes: notes.trim(),
    uploadedAt: new Date().toISOString(),
    storageMode: 'INDEXEDDB',
  };

  // 1. Always save locally into IndexedDB first (works 100% free & offline even for large PDFs/DWGs!)
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).put(baseRecord);
    tx.objectStore(STORE_BLOBS).put({ id, blob: file });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  // 2. Also sync to Firebase Cloud Storage if user is signed in & Blaze Storage is enabled
  const cloudRes = await uploadImportantFileToFirebase(user, baseRecord, file);
  if (cloudRes.synced && cloudRes.cloudUrl) {
    const syncedRecord: ImportantFileRecord = {
      ...baseRecord,
      storageMode: 'FIREBASE_CLOUD',
      cloudUrl: cloudRes.cloudUrl,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META], 'readwrite');
      tx.objectStore(STORE_META).put(syncedRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return syncedRecord;
  }

  return baseRecord;
}

export async function listAllImportantFiles(
  user: AuthUserProfile
): Promise<ImportantFileRecord[]> {
  const db = await openVaultDb();
  const localFiles = await new Promise<ImportantFileRecord[]>((resolve, reject) => {
    const tx = db.transaction([STORE_META], 'readonly');
    const req = tx.objectStore(STORE_META).getAll();
    req.onsuccess = () => resolve((req.result as ImportantFileRecord[]) || []);
    req.onerror = () => reject(req.error);
  });

  const cloudFiles = await listImportantFilesFromFirebase(user);
  const merged = new Map<string, ImportantFileRecord>();
  for (const lf of localFiles) merged.set(lf.id, lf);
  for (const cf of cloudFiles) merged.set(cf.id, cf);

  return Array.from(merged.values()).sort((a, b) =>
    b.uploadedAt.localeCompare(a.uploadedAt)
  );
}

export async function getImportantFileBlobUrl(record: ImportantFileRecord): Promise<string | null> {
  if (record.cloudUrl) return record.cloudUrl;
  const db = await openVaultDb();
  const blobObj = await new Promise<{ id: string; blob: Blob } | undefined>((resolve, reject) => {
    const tx = db.transaction([STORE_BLOBS], 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(record.id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  if (!blobObj?.blob) return null;
  return URL.createObjectURL(blobObj.blob);
}

export async function removeImportantFile(
  user: AuthUserProfile,
  id: string
): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  await deleteImportantFileFromFirebase(user, id);
}
