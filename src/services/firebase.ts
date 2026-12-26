import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  doc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import {
  getStorage,
  FirebaseStorage,
  ref,
  uploadString,
  uploadBytes,
  deleteObject,
  getDownloadURL,
} from 'firebase/storage';
import {
  AuditReport,
  AuthUserProfile,
  ProjectIntake,
  SampleSlotKey,
  ImportantFileRecord,
  StoredSampleBlueprint,
} from '../types/ksmart';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      !String(firebaseConfig.apiKey).includes('your_firebase') &&
      !String(firebaseConfig.projectId).includes('your-project-id')
  );
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;

if (isFirebaseConfigured()) {
  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);
  } catch (err) {
    console.warn('Firebase init skipped:', err);
  }
}

export const GUEST_USER: AuthUserProfile = {
  uid: 'local-guest',
  email: 'guest@local.studio',
  displayName: 'Local Engineer',
  photoURL: null,
  isGuest: true,
};

export function subscribeToAuth(cb: (user: AuthUserProfile) => void): () => void {
  if (!auth) {
    cb(GUEST_USER);
    return () => {};
  }
  return onAuthStateChanged(auth, (fbUser: User | null) => {
    if (!fbUser) cb(GUEST_USER);
    else {
      cb({
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Engineer',
        photoURL: fbUser.photoURL,
        isGuest: false,
      });
    }
  });
}

export async function loginWithGoogle(): Promise<void> {
  if (!auth) throw new Error('Add Firebase Web App keys in .env to enable Google Login.');
  await signInWithPopup(auth, new GoogleAuthProvider());
}

export async function loginWithEmail(email: string, password: string): Promise<void> {
  if (!auth) throw new Error('Add Firebase Web App keys in .env to enable Email Login.');
  await signInWithEmailAndPassword(auth, email, password);
}

export async function registerWithEmail(name: string, email: string, password: string): Promise<void> {
  if (!auth) throw new Error('Add Firebase Web App keys in .env to enable Sign Up.');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
}

export async function logoutFirebase(): Promise<void> {
  if (auth) await signOut(auth);
}

export async function saveProjectAudit(
  user: AuthUserProfile,
  projectId: string,
  intake: ProjectIntake,
  report: AuditReport,
  rawDxfText?: string,
  fileName?: string
): Promise<{ storageMode: 'FIREBASE' | 'LOCAL' }> {
  const localKey = 'ksmart_studio_v3_projects';
  const list = JSON.parse(localStorage.getItem(localKey) || '[]').filter((p: any) => p.id !== projectId);
  list.unshift({
    id: projectId,
    projectName: intake.projectName,
    category: intake.category,
    completionPct: report.completionPct,
    blockerCount: report.blockerCount,
    updatedAt: new Date().toISOString(),
  });
  localStorage.setItem(localKey, JSON.stringify(list.slice(0, 30)));

  if (!db || user.isGuest) return { storageMode: 'LOCAL' };

  let dxfUrl: string | null = null;
  if (storage && rawDxfText && fileName) {
    try {
      const sRef = ref(storage, `users/${user.uid}/projects/${projectId}/${Date.now()}_${fileName}`);
      await uploadString(sRef, rawDxfText, 'raw', { contentType: 'text/plain' });
      dxfUrl = await getDownloadURL(sRef);
    } catch {
      // Storage optional
    }
  }

  await setDoc(
    doc(db, 'users', user.uid, 'projects', projectId),
    {
      projectName: intake.projectName,
      category: intake.category,
      completionPct: report.completionPct,
      blockerCount: report.blockerCount,
      dxfUrl,
      metrics: report.metrics,
      serverUpdatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  return { storageMode: 'FIREBASE' };
}

export async function saveSampleBlueprintToFirebase(
  user: AuthUserProfile,
  blueprint: StoredSampleBlueprint,
  rawDxfText?: string
): Promise<'FIREBASE' | 'LOCAL'> {
  if (!db || user.isGuest) return 'LOCAL';
  let url = blueprint.dxfStorageUrl;
  if (storage && rawDxfText) {
    try {
      const sRef = ref(storage, `users/${user.uid}/samples/${blueprint.slot}_${blueprint.fileName}`);
      await uploadString(sRef, rawDxfText, 'raw', { contentType: 'text/plain' });
      url = await getDownloadURL(sRef);
    } catch {
      // optional
    }
  }
  await setDoc(doc(db, 'users', user.uid, 'samples', blueprint.slot), {
    ...blueprint,
    dxfStorageUrl: url ?? null,
    serverUpdatedAt: serverTimestamp(),
  });
  return 'FIREBASE';
}

export async function loadAllSampleBlueprintsFromFirebase(
  user: AuthUserProfile
): Promise<Partial<Record<SampleSlotKey, StoredSampleBlueprint>>> {
  if (!db || user.isGuest) return {};
  try {
    const snap = await getDocs(collection(db, 'users', user.uid, 'samples'));
    const out: Partial<Record<SampleSlotKey, StoredSampleBlueprint>> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as StoredSampleBlueprint;
      if (data?.slot) out[data.slot] = data;
    });
    return out;
  } catch {
    return {};
  }
}

export async function uploadImportantFileToFirebase(
  user: AuthUserProfile,
  record: ImportantFileRecord,
  file: File
): Promise<{ synced: boolean; cloudUrl?: string }> {
  if (!db || !storage || user.isGuest) return { synced: false };
  try {
    const path = `users/${user.uid}/importantFiles/${record.id}_${file.name}`;
    const sRef = ref(storage, path);
    await uploadBytes(sRef, file, { contentType: file.type || 'application/octet-stream' });
    const cloudUrl = await getDownloadURL(sRef);
    await setDoc(doc(db, 'users', user.uid, 'importantFiles', record.id), {
      ...record,
      storageMode: 'FIREBASE_CLOUD',
      cloudUrl,
      storagePath: path,
      serverUpdatedAt: serverTimestamp(),
    });
    return { synced: true, cloudUrl };
  } catch (err) {
    console.warn('Firebase Storage upload skipped (Storage requires Blaze plan):', err);
    return { synced: false };
  }
}

export async function listImportantFilesFromFirebase(
  user: AuthUserProfile
): Promise<ImportantFileRecord[]> {
  if (!db || user.isGuest) return [];
  try {
    const snap = await getDocs(collection(db, 'users', user.uid, 'importantFiles'));
    return snap.docs.map((d) => d.data() as ImportantFileRecord);
  } catch {
    return [];
  }
}

export async function deleteImportantFileFromFirebase(
  user: AuthUserProfile,
  recordId: string
): Promise<void> {
  if (!db || user.isGuest) return;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'importantFiles', recordId));
  } catch {
    // ignore
  }
}
