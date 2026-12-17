import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import {
  browserSessionPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ChangeLogEntry,
  HandoverMessage,
  ImportRecord,
  QcStatus,
  QcTestCriteriaByGas,
  ReportColumnConfig,
  SavedQcSchedule,
  TuItem,
  UserRole,
  ViewDisplayConfig,
} from '../types/qc';
import { resolveRoleFromAuthUser } from '../utils/permissions';
import { QC_CRITERIA_SCHEMA_VERSION } from '../utils/qcCriteria';

declare global {
  interface Window {
    __firebase_config?: string;
    __app_id?: string;
  }
  interface ImportMetaEnv {
    readonly VITE_FIREBASE_API_KEY?: string;
    readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
    readonly VITE_FIREBASE_PROJECT_ID?: string;
    readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
    readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
    readonly VITE_FIREBASE_APP_ID?: string;
    readonly VITE_APP_ID?: string;
    readonly VITE_ADMIN_EMAIL?: string;
    readonly VITE_QC_EMAIL?: string;
    readonly FIREBASE_API_KEY?: string;
    readonly FIREBASE_AUTH_DOMAIN?: string;
    readonly FIREBASE_PROJECT_ID?: string;
    readonly FIREBASE_STORAGE_BUCKET?: string;
    readonly FIREBASE_MESSAGING_SENDER_ID?: string;
    readonly FIREBASE_APP_ID?: string;
  }
}

const pickEnv = (...values: Array<string | undefined>): string => {
  for (const val of values) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
};

const getFirebaseConfig = (): {
  config: FirebaseOptions | null;
  appId: string;
} => {
  const envApiKey = pickEnv(
    import.meta.env.VITE_FIREBASE_API_KEY,
    import.meta.env.FIREBASE_API_KEY,
  );
  if (envApiKey) {
    const projectId = pickEnv(
      import.meta.env.VITE_FIREBASE_PROJECT_ID,
      import.meta.env.FIREBASE_PROJECT_ID,
    );
    const config: FirebaseOptions = {
      apiKey: envApiKey,
      authDomain:
        pickEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, import.meta.env.FIREBASE_AUTH_DOMAIN) ||
        undefined,
      projectId: projectId || undefined,
      storageBucket:
        pickEnv(
          import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
          import.meta.env.FIREBASE_STORAGE_BUCKET,
        ) || undefined,
      messagingSenderId:
        pickEnv(
          import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
          import.meta.env.FIREBASE_MESSAGING_SENDER_ID,
        ) || undefined,
      appId:
        pickEnv(import.meta.env.VITE_FIREBASE_APP_ID, import.meta.env.FIREBASE_APP_ID) ||
        undefined,
    };
    const appId = pickEnv(import.meta.env.VITE_APP_ID) || projectId || 'mgps-qc-tracker-app';
    return { config, appId };
  }

  if (typeof window !== 'undefined' && window.__firebase_config) {
    try {
      const parsed = JSON.parse(window.__firebase_config) as FirebaseOptions;
      const appId = window.__app_id || parsed.projectId || 'mgps-qc-tracker-app';
      return { config: parsed, appId };
    } catch (err) {
      console.warn('Failed to parse window.__firebase_config:', err);
    }
  }

  return { config: null, appId: 'mgps-qc-tracker-app' };
};

const ADMIN_EMAIL = pickEnv(import.meta.env.VITE_ADMIN_EMAIL) || 'admin@mgps.local';
const QC_EMAIL = pickEnv(import.meta.env.VITE_QC_EMAIL) || 'qc@mgps.local';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let resolvedAppId = 'mgps-qc-tracker-app';

const { config, appId } = getFirebaseConfig();
resolvedAppId = appId;

if (config) {
  try {
    appInstance = initializeApp(config);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
  } catch (err) {
    console.warn('Firebase initialization failed:', err);
  }
}

export const isFirebaseConfigured = Boolean(appInstance && authInstance && dbInstance);

const getPublicCollection = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return collection(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'tu_items');
};

const getPublicDoc = (docId: string) => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'tu_items', docId);
};

const getImportHistoryCollection = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return collection(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'import_history');
};

const getImportHistoryDoc = (docId: string) => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'import_history', docId);
};

const getChangeLogsCollection = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return collection(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'change_logs');
};

const getChangeLogDoc = (docId: string) => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'change_logs', docId);
};

const getHandoverMessagesCollection = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return collection(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'handover_messages');
};

const getHandoverMessageDoc = (docId: string) => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'handover_messages', docId);
};

const getQcSchedulesCollection = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return collection(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'qc_schedules');
};

const getQcScheduleDoc = (docId: string) => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'qc_schedules', docId);
};

const getInspectorsDoc = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(dbInstance, 'artifacts', resolvedAppId, 'public', 'data', 'app_config', 'inspectors');
};

const getQuickRemarksDoc = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(
    dbInstance,
    'artifacts',
    resolvedAppId,
    'public',
    'data',
    'app_config',
    'quick_remarks',
  );
};

const getQcCriteriaDoc = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(
    dbInstance,
    'artifacts',
    resolvedAppId,
    'public',
    'data',
    'app_config',
    'qc_test_criteria',
  );
};

const getReportColumnsDoc = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(
    dbInstance,
    'artifacts',
    resolvedAppId,
    'public',
    'data',
    'app_config',
    'report_columns',
  );
};

const getViewDisplayConfigDoc = () => {
  if (!dbInstance) throw new Error('Firestore not initialized');
  return doc(
    dbInstance,
    'artifacts',
    resolvedAppId,
    'public',
    'data',
    'app_config',
    'view_display',
  );
};

const mapAuthErrorMessage = (err: unknown): string => {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return '密碼錯誤或尚未於 Firebase 建立對應角色帳號';
  }
  if (code === 'auth/operation-not-allowed') {
    return '請先於 Firebase Console 啟用 Email/Password 與匿名登入';
  }
  if (code === 'auth/too-many-requests') {
    return '嘗試次數過多，請稍後再試';
  }
  if (code === 'auth/network-request-failed') {
    return '網路連線異常，請確認網路狀態';
  }
  return '登入失敗，請稍後再試';
};

export const subscribeAuthState = (onChange: (role: UserRole | null) => void): Unsubscribe => {
  if (!authInstance) {
    onChange(null);
    return () => {};
  }

  return onAuthStateChanged(authInstance, (user) => {
    const resolved = resolveRoleFromAuthUser(user, ADMIN_EMAIL, QC_EMAIL);
    onChange(resolved);
  });
};

export const loginWithRole = async (role: UserRole, password = ''): Promise<UserRole> => {
  if (!authInstance) {
    throw new Error('Firebase 尚未設定');
  }

  try {
    // Session-only persistence: new tab / reopened browser always lands on login homepage,
    // while same-tab F5 refresh preserves the active session.
    await setPersistence(authInstance, browserSessionPersistence);

    if (role === 'guest') {
      await signInAnonymously(authInstance);
      return 'guest';
    }

    const email = role === 'admin' ? ADMIN_EMAIL : QC_EMAIL;
    await signInWithEmailAndPassword(authInstance, email, password);
    return role;
  } catch (err) {
    throw new Error(mapAuthErrorMessage(err));
  }
};

export const logoutFirebase = async (): Promise<void> => {
  if (!authInstance) return;
  await signOut(authInstance);
};

export const getCurrentAuthIdToken = async (): Promise<string | null> => {
  if (!authInstance?.currentUser) return null;
  try {
    return await authInstance.currentUser.getIdToken();
  } catch {
    return null;
  }
};

export interface FirestoreSubscriptionCallbacks {
  onDataUpdate: (items: Record<string, unknown>[]) => void;
  onImportHistoryUpdate: (records: Record<string, unknown>[]) => void;
  onChangeLogsUpdate: (logs: Record<string, unknown>[]) => void;
  onInspectorsUpdate: (names: string[]) => void;
  onQuickRemarksUpdate: (messages: string[]) => void;
  onQcCriteriaUpdate: (raw: unknown, schemaVersion?: number) => void;
  onReportColumnsUpdate: (raw: unknown) => void;
  onViewDisplayConfigUpdate: (raw: unknown) => void;
  onHandoverMessagesUpdate: (messages: Record<string, unknown>[]) => void;
  onQcSchedulesUpdate: (schedules: Record<string, unknown>[]) => void;
  onError?: (error: unknown) => void;
}

export const subscribeFirestoreData = (
  role: UserRole,
  callbacks: FirestoreSubscriptionCallbacks,
): Unsubscribe => {
  if (!authInstance?.currentUser || !dbInstance) {
    return () => {};
  }

  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      getPublicCollection(),
      (snapshot) => {
        const items: Record<string, unknown>[] = [];
        snapshot.forEach((docSnap) => {
          items.push({ id: docSnap.id, ...docSnap.data() });
        });
        callbacks.onDataUpdate(items);
      },
      (error) => {
        console.error('Firestore Snapshot Listener Error:', error);
        callbacks.onError?.(error);
      },
    ),
  );

  unsubs.push(
    onSnapshot(
      getInspectorsDoc(),
      (docSnap) => {
        if (docSnap.exists()) {
          const raw = docSnap.data();
          const names = Array.isArray(raw.names)
            ? raw.names.map((n) => String(n || '').trim()).filter(Boolean)
            : [];
          callbacks.onInspectorsUpdate(names);
        } else {
          callbacks.onInspectorsUpdate([]);
        }
      },
      (error) => {
        console.error('Firestore Inspectors Listener Error:', error);
      },
    ),
  );

  unsubs.push(
    onSnapshot(
      getQuickRemarksDoc(),
      (docSnap) => {
        if (docSnap.exists()) {
          const raw = docSnap.data();
          const messages = Array.isArray(raw.messages)
            ? raw.messages.map((m) => String(m || '').trim()).filter(Boolean)
            : [];
          callbacks.onQuickRemarksUpdate(messages);
        } else {
          callbacks.onQuickRemarksUpdate([]);
        }
      },
      (error) => {
        console.error('Firestore Quick Remarks Listener Error:', error);
      },
    ),
  );

  unsubs.push(
    onSnapshot(
      getQcCriteriaDoc(),
      (docSnap) => {
        if (docSnap.exists()) {
          const raw = docSnap.data();
          const ver = typeof raw.version === 'number' ? raw.version : 1;
          callbacks.onQcCriteriaUpdate(raw.criteria ?? null, ver);
        } else {
          callbacks.onQcCriteriaUpdate(null, QC_CRITERIA_SCHEMA_VERSION);
        }
      },
      (error) => {
        console.error('Firestore QC Criteria Listener Error:', error);
      },
    ),
  );

  unsubs.push(
    onSnapshot(
      getViewDisplayConfigDoc(),
      (docSnap) => {
        if (docSnap.exists()) {
          const raw = docSnap.data();
          callbacks.onViewDisplayConfigUpdate(raw.config ?? null);
        } else {
          callbacks.onViewDisplayConfigUpdate(null);
        }
      },
      (error) => {
        console.error('Firestore View Display Config Listener Error:', error);
      },
    ),
  );

  if (role === 'admin' || role === 'qc') {
    unsubs.push(
      onSnapshot(
        getReportColumnsDoc(),
        (docSnap) => {
          if (docSnap.exists()) {
            const raw = docSnap.data();
            callbacks.onReportColumnsUpdate(raw.columns ?? null);
          } else {
            callbacks.onReportColumnsUpdate(null);
          }
        },
        (error) => {
          console.error('Firestore Report Columns Listener Error:', error);
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        getHandoverMessagesCollection(),
        (snapshot) => {
          const messages: Record<string, unknown>[] = [];
          snapshot.forEach((docSnap) => {
            messages.push({ id: docSnap.id, ...docSnap.data() });
          });
          callbacks.onHandoverMessagesUpdate(messages);
        },
        (error) => {
          console.error('Firestore Handover Messages Listener Error:', error);
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        getQcSchedulesCollection(),
        (snapshot) => {
          const schedules: Record<string, unknown>[] = [];
          snapshot.forEach((docSnap) => {
            schedules.push({ id: docSnap.id, ...docSnap.data() });
          });
          callbacks.onQcSchedulesUpdate(schedules);
        },
        (error) => {
          console.error('Firestore QC Schedules Listener Error:', error);
        },
      ),
    );
  }

  if (role === 'admin') {
    unsubs.push(
      onSnapshot(
        getImportHistoryCollection(),
        (snapshot) => {
          const records: Record<string, unknown>[] = [];
          snapshot.forEach((docSnap) => {
            records.push({ id: docSnap.id, ...docSnap.data() });
          });
          callbacks.onImportHistoryUpdate(records);
        },
        (error) => {
          console.error('Firestore Import History Listener Error:', error);
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        getChangeLogsCollection(),
        (snapshot) => {
          const logs: Record<string, unknown>[] = [];
          snapshot.forEach((docSnap) => {
            logs.push({ id: docSnap.id, ...docSnap.data() });
          });
          callbacks.onChangeLogsUpdate(logs);
        },
        (error) => {
          console.error('Firestore Change Logs Listener Error:', error);
        },
      ),
    );
  }

  return () => {
    unsubs.forEach((unsub) => unsub());
  };
};

const CHUNK_SIZE = 200;

export const firebaseOps = {
  saveItem: async (item: TuItem): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await setDoc(
      getPublicDoc(item.id),
      {
        ...item,
        isFullTest: Boolean(item.isFullTest),
        testResults: item.testResults || {},
        isCylinderTest: Boolean(item.isCylinderTest),
        ...(item.cylinderStatus ? { cylinderStatus: item.cylinderStatus } : {}),
        ...(item.cylinderInspectedBy !== undefined
          ? { cylinderInspectedBy: item.cylinderInspectedBy }
          : {}),
        ...(item.cylinderInspectedAt !== undefined
          ? { cylinderInspectedAt: item.cylinderInspectedAt }
          : {}),
        cylinderTestResults: item.cylinderTestResults || {},
      },
      { merge: true },
    );
  },

  updateItem: async (id: string, fields: Partial<TuItem>): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await updateDoc(getPublicDoc(id), { ...fields, updatedAt: new Date().toISOString() });
  },

  deleteItem: async (id: string): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await deleteDoc(getPublicDoc(id));
  },

  deleteBatch: async (ids: string[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !ids.length) return;
    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const chunk = ids.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((id) => batch.delete(getPublicDoc(id)));
      await batch.commit();
    }
  },

  saveImportRecords: async (records: ImportRecord[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !records.length) return;
    for (let i = 0; i < records.length; i += CHUNK_SIZE) {
      const chunk = records.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((rec) => {
        const payload = { ...rec };
        if (payload.error === undefined) delete payload.error;
        batch.set(getImportHistoryDoc(rec.id), payload, { merge: true });
      });
      await batch.commit();
    }
  },

  deleteImportRecord: async (id: string): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await deleteDoc(getImportHistoryDoc(id));
  },

  clearImportHistory: async (records: ImportRecord[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !records.length) return;
    for (let i = 0; i < records.length; i += CHUNK_SIZE) {
      const chunk = records.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((rec) => batch.delete(getImportHistoryDoc(rec.id)));
      await batch.commit();
    }
  },

  saveInspectors: async (names: string[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await setDoc(
      getInspectorsDoc(),
      { names, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  },

  saveQuickRemarks: async (messages: string[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await setDoc(
      getQuickRemarksDoc(),
      { messages, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  },

  saveQcCriteria: async (criteria: QcTestCriteriaByGas): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await setDoc(
      getQcCriteriaDoc(),
      { criteria, version: QC_CRITERIA_SCHEMA_VERSION, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  },

  saveReportColumns: async (columns: ReportColumnConfig[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await setDoc(
      getReportColumnsDoc(),
      { columns, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  },

  saveViewDisplayConfig: async (config: ViewDisplayConfig): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await setDoc(
      getViewDisplayConfigDoc(),
      { config, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  },

  addChangeLog: async (entry: ChangeLogEntry): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await setDoc(getChangeLogDoc(entry.id), entry);
  },

  saveHandoverMessage: async (msg: HandoverMessage): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    const payload: Record<string, unknown> = {
      id: msg.id,
      content: msg.content,
      author: msg.author,
      authorRole: msg.authorRole,
      createdAt: msg.createdAt,
      pinned: Boolean(msg.pinned),
      resolved: Boolean(msg.resolved),
      resolvedBy: msg.resolvedBy || '',
      resolvedAt: msg.resolvedAt || '',
    };
    await setDoc(getHandoverMessageDoc(msg.id), payload, { merge: true });
  },

  updateHandoverMessage: async (
    id: string,
    fields: Partial<HandoverMessage>,
  ): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    const payload: Record<string, unknown> = {};
    Object.entries(fields).forEach(([k, v]) => {
      if (v !== undefined) payload[k] = v;
    });
    await updateDoc(getHandoverMessageDoc(id), payload);
  },

  deleteHandoverMessage: async (id: string): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await deleteDoc(getHandoverMessageDoc(id));
  },

  saveQcSchedule: async (schedule: SavedQcSchedule): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await setDoc(getQcScheduleDoc(schedule.id), schedule, { merge: true });
  },

  deleteQcSchedule: async (id: string): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    await deleteDoc(getQcScheduleDoc(id));
  },

  clearChangeLogs: async (entries: ChangeLogEntry[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !entries.length) return;
    for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
      const chunk = entries.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((entry) => batch.delete(getChangeLogDoc(entry.id)));
      await batch.commit();
    }
  },

  updateBatchFields: async (ids: string[], fields: Partial<TuItem>): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !ids.length) return;
    const nowIso = new Date().toISOString();
    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const chunk = ids.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((id) => {
        batch.update(getPublicDoc(id), { ...fields, updatedAt: nowIso });
      });
      await batch.commit();
    }
  },

  updateBatchItemPatches: async (
    updates: Array<{ id: string; patch: Partial<TuItem> }>,
  ): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !updates.length) return;
    const nowIso = new Date().toISOString();
    for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
      const chunk = updates.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach(({ id, patch }) => {
        batch.update(getPublicDoc(id), { ...patch, updatedAt: nowIso });
      });
      await batch.commit();
    }
  },

  saveBatch: async (items: TuItem[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !items.length) return;
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const chunk = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((item) => {
        batch.set(getPublicDoc(item.id), item, { merge: true });
      });
      await batch.commit();
    }
  },

  updateBatchStatus: async (
    ids: string[],
    newStatus: QcStatus,
    stamp: { inspectedBy: string; inspectedAt: string },
  ): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !ids.length) return;
    const nowIso = new Date().toISOString();
    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const chunk = ids.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((id) => {
        batch.update(getPublicDoc(id), {
          status: newStatus,
          inspectedBy: stamp.inspectedBy,
          inspectedAt: stamp.inspectedAt,
          updatedAt: nowIso,
        });
      });
      await batch.commit();
    }
  },

  clearAll: async (items: TuItem[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance || !items.length) return;
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const chunk = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((item) => {
        batch.delete(getPublicDoc(item.id));
      });
      await batch.commit();
    }
  },

  replaceAll: async (currentItems: TuItem[], restoredItems: TuItem[]): Promise<void> => {
    if (!authInstance?.currentUser || !dbInstance) return;
    const restoredIds = new Set(restoredItems.map((i) => i.id));
    const toDelete = currentItems.filter((i) => !restoredIds.has(i.id));

    for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
      const chunk = toDelete.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((item) => batch.delete(getPublicDoc(item.id)));
      await batch.commit();
    }
    for (let i = 0; i < restoredItems.length; i += CHUNK_SIZE) {
      const chunk = restoredItems.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(dbInstance);
      chunk.forEach((item) => batch.set(getPublicDoc(item.id), item));
      await batch.commit();
    }
  },
};
