import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

import { normalizeCourseName } from '@/constants/courses';
import { PracticalSession } from '@/types/attendance';
import { FineRecord, PaymentTransaction } from '@/types/fine';
import { LabLocation } from '@/types/lab';
import { isRoomMatchingLab } from '@/utils/geo';
import { DEFAULT_FINE_AMOUNT, DEFAULT_GRACE_PERIOD_MINUTES } from '@/utils/lateness';
import { db, isFirebaseConfigured } from './firebase';

/**
 * Daftar lokasi resmi Laboratorium Informatika (Gedung E & Gedung AP).
 */
export const DEFAULT_LABS: LabLocation[] = [
  {
    id: 'lab-d',
    name: 'Lab D',
    building: 'Gedung E',
    courseName: 'Basis Data',
    latitude: -7.048043225501853,
    longitude: 110.44095559325535,
    radiusMeters: 50,
    gracePeriodMinutes: DEFAULT_GRACE_PERIOD_MINUTES,
    fineAmount: DEFAULT_FINE_AMOUNT,
    assignedStudentIds: [
      'mDZOvU3OiKUl037f9C1DuX5O6IH3',
      'JptPsdlcQPeUg9tVahmaaJGFcR23',
    ],
    assignedAssistantIds: ['EW1rsd5cTZR6iW0xDQdchJ4CYdd2'],
    aslabId: 'aslab-ppk-01',
    updatedBy: 'Sistem Lab Informatika',
    updatedAt: '2026-11-25T08:00:00.000Z',
  },
  {
    id: 'lab-c',
    name: 'Lab C',
    building: 'Gedung E',
    courseName: 'Pengembangan Platform Khusus',
    latitude: -7.048275438394482,
    longitude: 110.44079360640808,
    radiusMeters: 50,
    gracePeriodMinutes: DEFAULT_GRACE_PERIOD_MINUTES,
    fineAmount: DEFAULT_FINE_AMOUNT,
    assignedStudentIds: ['wgxCVH0QxiZ7VsEYPQprqW6KKAJ3'],
    assignedAssistantIds: ['SxbmMvFvLcRUPSEhOiyJRfNpOzg1'],
    aslabId: 'aslab-ppk-01',
    updatedBy: 'Sistem Lab Informatika',
    updatedAt: '2026-11-25T08:00:00.000Z',
  },
  {
    id: 'lab-b',
    name: 'Lab B',
    building: 'Gedung E',
    courseName: 'Struktur Data',
    latitude: -7.048277423119559,
    longitude: 110.4407486100616,
    radiusMeters: 50,
    gracePeriodMinutes: DEFAULT_GRACE_PERIOD_MINUTES,
    fineAmount: DEFAULT_FINE_AMOUNT,
    assignedStudentIds: ['MMu4kWP6WKaAhKvSDDiCJ5Jjhxw1'],
    assignedAssistantIds: ['iUuzqYziLZhWndnZdh9bx4NRsSe2'],
    aslabId: 'aslab-ppk-01',
    updatedBy: 'Sistem Lab Informatika',
    updatedAt: '2026-11-25T08:00:00.000Z',
  },
  {
    id: 'lab-ap',
    name: 'Lab AP',
    building: 'Gedung AP',
    courseName: 'Pembelajaran Mesin',
    latitude: -7.049055499550855,
    longitude: 110.4416543631835,
    radiusMeters: 50,
    gracePeriodMinutes: DEFAULT_GRACE_PERIOD_MINUTES,
    fineAmount: DEFAULT_FINE_AMOUNT,
    assignedStudentIds: [],
    assignedAssistantIds: [],
    aslabId: 'aslab-ppk-01',
    updatedBy: 'Sistem Lab Informatika',
    updatedAt: '2026-11-25T08:00:00.000Z',
  },
];

const LEGACY_LAB_IDS = new Set([
  'lab-komputer-1',
  'lab-komputer-2',
  'lab-basis-data',
  'lab-jaringan',
  'lab-riset-ai',
]);

const LEGACY_LAB_NAMES = new Set([
  'lab komputer 1',
  'lab komputer 2',
  'lab basis data',
  'lab jaringan',
  'lab riset & kecerdasan buatan',
]);

function isLegacyLab(lab: Partial<LabLocation> & { id: string }): boolean {
  if (LEGACY_LAB_IDS.has(lab.id.trim().toLowerCase())) return true;
  if (lab.name && LEGACY_LAB_NAMES.has(lab.name.trim().toLowerCase())) return true;
  return false;
}

let localLabsStore: LabLocation[] = [...DEFAULT_LABS];
const labListeners = new Set<() => void>();
let isSyncingDefaultLabs = false;
let hasCleanedLegacyLabs = false;

function notifyLabListeners() {
  labListeners.forEach((listener) => listener());
}

function sanitizeLabPayload(lab: LabLocation): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [k, v] of Object.entries(lab)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}

function mergeLabs(remoteLabs: LabLocation[]): LabLocation[] {
  const byId = new Map<string, LabLocation>();
  DEFAULT_LABS.forEach((lab) => byId.set(lab.id, lab));

  localLabsStore.forEach((lab) => {
    if (!isLegacyLab(lab)) {
      byId.set(lab.id, lab);
    }
  });

  remoteLabs.forEach((lab) => {
    if (!isLegacyLab(lab)) {
      const defaultMatch = DEFAULT_LABS.find((d) => d.id === lab.id);
      if (defaultMatch) {
        byId.set(lab.id, {
          ...defaultMatch,
          ...lab,
          gracePeriodMinutes:
            lab.gracePeriodMinutes ?? defaultMatch.gracePeriodMinutes,
          fineAmount: lab.fineAmount ?? defaultMatch.fineAmount,
          assignedStudentIds:
            lab.assignedStudentIds ?? defaultMatch.assignedStudentIds ?? [],
          assignedAssistantIds:
            lab.assignedAssistantIds ?? defaultMatch.assignedAssistantIds ?? [],
        });
      } else {
        byId.set(lab.id, {
          ...lab,
          gracePeriodMinutes:
            lab.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES,
          fineAmount: lab.fineAmount ?? DEFAULT_FINE_AMOUNT,
          assignedStudentIds: lab.assignedStudentIds ?? [],
          assignedAssistantIds: lab.assignedAssistantIds ?? [],
        });
      }
    }
  });

  const orderMap = new Map(DEFAULT_LABS.map((l, idx) => [l.id, idx]));
  const merged = Array.from(byId.values());
  merged.sort((a, b) => {
    const oa = orderMap.get(a.id) ?? 99;
    const ob = orderMap.get(b.id) ?? 99;
    if (oa !== ob) return oa - ob;
    return a.name.localeCompare(b.name);
  });

  localLabsStore = merged;
  return merged;
}

async function syncDefaultLabsAndCleanupLegacy(
  existingIds?: string[]
): Promise<void> {
  if (!isFirebaseConfigured || isSyncingDefaultLabs) return;
  isSyncingDefaultLabs = true;
  try {
    for (const lab of DEFAULT_LABS) {
      await setDoc(doc(db, 'labs', lab.id), sanitizeLabPayload(lab), {
        merge: true,
      });
    }

    if (!hasCleanedLegacyLabs) {
      const idsToRemove = existingIds
        ? existingIds.filter((id) => LEGACY_LAB_IDS.has(id.toLowerCase()))
        : Array.from(LEGACY_LAB_IDS);

      for (const oldId of idsToRemove) {
        try {
          await deleteDoc(doc(db, 'labs', oldId));
        } catch {
          // Abaikan bila dibatasi security rules untuk akun non-admin
        }
      }
      hasCleanedLegacyLabs = true;
    }
  } catch (err) {
    console.warn('Tidak dapat menyinkronkan koleksi labs:', err);
  } finally {
    isSyncingDefaultLabs = false;
  }
}

export function getLabsSync(): LabLocation[] {
  return [...localLabsStore];
}

/**
 * Mengambil seluruh daftar laboratorium dari Firestore (otomatis membersihkan lab lama & seed 4 lab resmi).
 */
export async function getLabs(): Promise<LabLocation[]> {
  if (isFirebaseConfigured) {
    try {
      const snap = await getDocs(collection(db, 'labs'));
      const docIds = snap.docs.map((d) => d.id);
      const missingNewLabs = DEFAULT_LABS.some((dl) => !docIds.includes(dl.id));
      const hasLegacyDocs = docIds.some((id) =>
        LEGACY_LAB_IDS.has(id.toLowerCase())
      );

      if (snap.empty || missingNewLabs || hasLegacyDocs) {
        void syncDefaultLabsAndCleanupLegacy(docIds);
      }

      const remoteLabs: LabLocation[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LabLocation, 'id'>),
      }));
      return mergeLabs(remoteLabs);
    } catch {
      // Fallback ke store lokal jika offline
    }
  }
  return [...localLabsStore];
}

/**
 * Real-time listener daftar laboratorium (SRS-S3-04, SRS-S3-05, & Sprint 4 Aslab).
 */
export function subscribeLabs(
  onUpdate: (labs: LabLocation[]) => void
): () => void {
  if (isFirebaseConfigured) {
    try {
      const q = query(collection(db, 'labs'));
      const unsubFirestore = onSnapshot(
        q,
        (snap) => {
          const docIds = snap.docs.map((d) => d.id);
          const missingNewLabs = DEFAULT_LABS.some(
            (dl) => !docIds.includes(dl.id)
          );
          const hasLegacyDocs = docIds.some((id) =>
            LEGACY_LAB_IDS.has(id.toLowerCase())
          );

          if (snap.empty || missingNewLabs || hasLegacyDocs) {
            void syncDefaultLabsAndCleanupLegacy(docIds);
          }

          const remoteLabs: LabLocation[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LabLocation, 'id'>),
          }));
          onUpdate(mergeLabs(remoteLabs));
        },
        (err) => {
          console.warn('Real-time labs listener error:', err);
          onUpdate([...localLabsStore]);
        }
      );

      const localListener = () => onUpdate([...localLabsStore]);
      labListeners.add(localListener);

      return () => {
        unsubFirestore();
        labListeners.delete(localListener);
      };
    } catch (err) {
      console.warn('Could not setup labs listener:', err);
    }
  }

  onUpdate([...localLabsStore]);
  const localListener = () => onUpdate([...localLabsStore]);
  labListeners.add(localListener);
  return () => {
    labListeners.delete(localListener);
  };
}

/**
 * Mencari data lokasi lab berdasarkan nama ruangan (`session.room`) atau ID lab.
 */
export async function getLabByRoomName(
  roomName: string
): Promise<LabLocation | null> {
  if (!(roomName || '').trim()) return null;
  const labs = await getLabs();
  const found = labs.find((l) => isRoomMatchingLab(roomName, l));
  return found ?? null;
}

function buildLabIdFromName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  if (!slug) return `lab-${Date.now()}`;
  return slug.startsWith('lab-') ? slug : `lab-${slug}`;
}

/**
 * Menyimpan/memperbarui lokasi, radius, grace period, & denda laboratorium ke Cloud Firestore (SRS-S3-03 & SRS-S4-01).
 */
export async function upsertLabLocation(
  lab: Omit<LabLocation, 'updatedAt'>
): Promise<LabLocation> {
  const existing = localLabsStore.find((l) => l.id === lab.id);
  const resolvedId = lab.id.trim() || buildLabIdFromName(lab.name);
  const updatedLab: LabLocation = {
    ...existing,
    ...lab,
    id: resolvedId,
    name: lab.name.trim(),
    building: lab.building.trim() || 'Gedung E',
    courseName: lab.courseName ? normalizeCourseName(lab.courseName) : existing?.courseName,
    radiusMeters: Math.max(5, Number(lab.radiusMeters) || 50),
    gracePeriodMinutes: Math.max(
      0,
      Number(
        lab.gracePeriodMinutes ??
          existing?.gracePeriodMinutes ??
          DEFAULT_GRACE_PERIOD_MINUTES
      )
    ),
    fineAmount: Math.max(
      0,
      Number(lab.fineAmount ?? existing?.fineAmount ?? DEFAULT_FINE_AMOUNT)
    ),
    assignedStudentIds:
      lab.assignedStudentIds ?? existing?.assignedStudentIds ?? [],
    assignedAssistantIds:
      lab.assignedAssistantIds ?? existing?.assignedAssistantIds ?? [],
    updatedAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured) {
    try {
      await setDoc(
        doc(db, 'labs', updatedLab.id),
        sanitizeLabPayload(updatedLab),
        { merge: true }
      );
    } catch (err) {
      console.warn('Gagal menyimpan lokasi lab ke Firestore:', err);
    }
  }

  const idx = localLabsStore.findIndex((l) => l.id === updatedLab.id);
  if (idx >= 0) {
    localLabsStore[idx] = updatedLab;
  } else {
    localLabsStore = [...localLabsStore, updatedLab];
  }
  notifyLabListeners();
  return updatedLab;
}

// ============================================================================
// SPRINT 4 (ZAIDAN) — MANAJEMEN LAB OLEH ASLAB (SRS-S4-01) & DASHBOARD (SRS-S4-02)
// ============================================================================

export interface BulkLabRowInput {
  name: string;
  building: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  gracePeriodMinutes: number;
  fineAmount: number;
}

/**
 * Opsi A (SRS-S4-01): Insert 1 atau banyak laboratorium sekaligus untuk 1 mata kuliah tertentu.
 */
export async function bulkInsertLabsForCourse(
  courseName: string,
  rows: BulkLabRowInput[],
  aslabInfo?: { uid?: string; name?: string }
): Promise<{ insertedCount: number; labs: LabLocation[] }> {
  const normalizedCourse = normalizeCourseName(courseName);
  const savedLabs: LabLocation[] = [];

  for (const row of rows) {
    const cleanName = row.name.trim();
    if (!cleanName) continue;
    const existing = localLabsStore.find(
      (l) => l.name.trim().toLowerCase() === cleanName.toLowerCase()
    );

    const saved = await upsertLabLocation({
      id: existing?.id || buildLabIdFromName(cleanName),
      name: cleanName,
      building: row.building.trim() || 'Gedung E',
      courseName: normalizedCourse,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      radiusMeters: Math.max(5, Number(row.radiusMeters) || 50),
      gracePeriodMinutes: Math.max(
        0,
        Number(row.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES)
      ),
      fineAmount: Math.max(0, Number(row.fineAmount ?? DEFAULT_FINE_AMOUNT)),
      assignedStudentIds: existing?.assignedStudentIds ?? [],
      assignedAssistantIds: existing?.assignedAssistantIds ?? [],
      aslabId: aslabInfo?.uid || existing?.aslabId,
      updatedBy: aslabInfo?.name || 'Asisten Laboratorium',
    });
    savedLabs.push(saved);
  }

  return { insertedCount: savedLabs.length, labs: savedLabs };
}

export interface BulkStudentRowInput {
  studentName: string;
  studentNim: string;
  email: string;
}

export interface BulkAssistantRowInput {
  assistantName: string;
  assistantCode: string;
  email: string;
}

async function resolveOrCreateMemberUser(params: {
  role: 'STUDENT' | 'ASSISTANT';
  name: string;
  identifier: string;
  email: string;
}): Promise<{ uid: string; created: boolean }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const cleanIdentifier = params.identifier.trim();
  const cleanName = params.name.trim();

  if (isFirebaseConfigured) {
    try {
      // 1. Cari berdasar email di koleksi users
      const qEmail = query(
        collection(db, 'users'),
        where('email', '==', normalizedEmail)
      );
      const emailSnap = await getDocs(qEmail);
      if (!emailSnap.empty) {
        return { uid: emailSnap.docs[0].id, created: false };
      }

      // 2. Cari berdasar NIM / Kode Asisten
      const qIdf = query(
        collection(db, 'users'),
        where('identifier', '==', cleanIdentifier)
      );
      const idfSnap = await getDocs(qIdf);
      if (!idfSnap.empty) {
        return { uid: idfSnap.docs[0].id, created: false };
      }

      // 3. Buat dokumen profil baru di Firestore `users`
      const prefix = params.role === 'STUDENT' ? 'stu' : 'ast';
      const slug = cleanIdentifier
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      const newUid = `aslab-${prefix}-${slug || Date.now()}`;
      await setDoc(
        doc(db, 'users', newUid),
        {
          email: normalizedEmail,
          name: cleanName,
          role: params.role,
          identifier: cleanIdentifier,
          approvalStatus: 'APPROVED',
          enrolledClasses: [],
          createdAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return { uid: newUid, created: true };
    } catch (err) {
      console.warn('Gagal menyinkronkan user anggota lab ke Firestore:', err);
    }
  }

  const slug = cleanIdentifier.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    uid: `local-${params.role.toLowerCase()}-${slug || Date.now()}`,
    created: true,
  };
}

/**
 * Opsi B (SRS-S4-01): Menambahkan 1 atau banyak praktikan ke laboratorium target tertentu.
 */
export async function insertStudentsToLab(
  labId: string,
  rows: BulkStudentRowInput[],
  updatedBy?: string
): Promise<{ addedCount: number; createdUsersCount: number; studentIds: string[] }> {
  if (!labId) throw new Error('Laboratorium tujuan wajib dipilih.');

  const resolvedIds: string[] = [];
  let createdUsersCount = 0;

  for (const row of rows) {
    if (!row.studentName.trim() || !row.studentNim.trim() || !row.email.trim()) {
      continue;
    }
    const { uid, created } = await resolveOrCreateMemberUser({
      role: 'STUDENT',
      name: row.studentName,
      identifier: row.studentNim,
      email: row.email,
    });
    if (created) createdUsersCount++;
    if (!resolvedIds.includes(uid)) {
      resolvedIds.push(uid);
    }
  }

  if (resolvedIds.length === 0) {
    return { addedCount: 0, createdUsersCount: 0, studentIds: [] };
  }

  const nowIso = new Date().toISOString();
  if (isFirebaseConfigured) {
    try {
      await setDoc(
        doc(db, 'labs', labId),
        {
          assignedStudentIds: arrayUnion(...resolvedIds),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Gagal menyimpan praktikan ke lab Firestore:', err);
    }
  }

  localLabsStore = localLabsStore.map((lab) => {
    if (lab.id !== labId) return lab;
    const mergedIds = Array.from(
      new Set([...(lab.assignedStudentIds ?? []), ...resolvedIds])
    );
    return {
      ...lab,
      assignedStudentIds: mergedIds,
      updatedBy: updatedBy || lab.updatedBy,
      updatedAt: nowIso,
    };
  });
  notifyLabListeners();

  return {
    addedCount: resolvedIds.length,
    createdUsersCount,
    studentIds: resolvedIds,
  };
}

/**
 * Opsi C (SRS-S4-01): Menambahkan 1 atau banyak asprak ke laboratorium target tertentu.
 */
export async function insertAssistantsToLab(
  labId: string,
  rows: BulkAssistantRowInput[],
  updatedBy?: string
): Promise<{ addedCount: number; createdUsersCount: number; assistantIds: string[] }> {
  if (!labId) throw new Error('Laboratorium tujuan wajib dipilih.');

  const resolvedIds: string[] = [];
  let createdUsersCount = 0;

  for (const row of rows) {
    if (!row.assistantName.trim() || !row.assistantCode.trim() || !row.email.trim()) {
      continue;
    }
    const { uid, created } = await resolveOrCreateMemberUser({
      role: 'ASSISTANT',
      name: row.assistantName,
      identifier: row.assistantCode,
      email: row.email,
    });
    if (created) createdUsersCount++;
    if (!resolvedIds.includes(uid)) {
      resolvedIds.push(uid);
    }
  }

  if (resolvedIds.length === 0) {
    return { addedCount: 0, createdUsersCount: 0, assistantIds: [] };
  }

  const nowIso = new Date().toISOString();
  if (isFirebaseConfigured) {
    try {
      await setDoc(
        doc(db, 'labs', labId),
        {
          assignedAssistantIds: arrayUnion(...resolvedIds),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Gagal menyimpan asprak ke lab Firestore:', err);
    }
  }

  localLabsStore = localLabsStore.map((lab) => {
    if (lab.id !== labId) return lab;
    const mergedIds = Array.from(
      new Set([...(lab.assignedAssistantIds ?? []), ...resolvedIds])
    );
    return {
      ...lab,
      assignedAssistantIds: mergedIds,
      updatedBy: updatedBy || lab.updatedBy,
      updatedAt: nowIso,
    };
  });
  notifyLabListeners();

  return {
    addedCount: resolvedIds.length,
    createdUsersCount,
    assistantIds: resolvedIds,
  };
}

/**
 * Memindahkan 1 praktikan antar laboratorium (TANPA perpindahan jadwal praktikum).
 */
export async function transferStudentBetweenLabs(params: {
  studentId: string;
  fromLabId: string;
  toLabId: string;
  updatedBy?: string;
}): Promise<void> {
  const { studentId, fromLabId, toLabId, updatedBy } = params;
  if (!studentId || !fromLabId || !toLabId) {
    throw new Error('Data praktikan, lab asal, dan lab tujuan wajib diisi.');
  }
  if (fromLabId === toLabId) {
    throw new Error('Laboratorium tujuan harus berbeda dari laboratorium asal.');
  }

  const nowIso = new Date().toISOString();

  if (isFirebaseConfigured) {
    try {
      const fromRef = doc(db, 'labs', fromLabId);
      const toRef = doc(db, 'labs', toLabId);
      const fromSnap = await getDoc(fromRef);
      if (fromSnap.exists()) {
        await updateDoc(fromRef, {
          assignedStudentIds: arrayRemove(studentId),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        });
      }
      await setDoc(
        toRef,
        {
          assignedStudentIds: arrayUnion(studentId),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Gagal memindahkan praktikan di Firestore:', err);
    }
  }

  localLabsStore = localLabsStore.map((lab) => {
    if (lab.id === fromLabId) {
      return {
        ...lab,
        assignedStudentIds: (lab.assignedStudentIds ?? []).filter(
          (id) => id !== studentId
        ),
        updatedAt: nowIso,
      };
    }
    if (lab.id === toLabId) {
      return {
        ...lab,
        assignedStudentIds: Array.from(
          new Set([...(lab.assignedStudentIds ?? []), studentId])
        ),
        updatedAt: nowIso,
      };
    }
    return lab;
  });
  notifyLabListeners();
}

/**
 * Memindahkan 1 aslab / asprak antar laboratorium (TANPA perpindahan jadwal praktikum).
 */
export async function transferAssistantBetweenLabs(params: {
  assistantId: string;
  fromLabId: string;
  toLabId: string;
  updatedBy?: string;
}): Promise<void> {
  const { assistantId, fromLabId, toLabId, updatedBy } = params;
  if (!assistantId || !fromLabId || !toLabId) {
    throw new Error('Data aslab/asprak, lab asal, dan lab tujuan wajib diisi.');
  }
  if (fromLabId === toLabId) {
    throw new Error('Laboratorium tujuan harus berbeda dari laboratorium asal.');
  }

  const nowIso = new Date().toISOString();

  if (isFirebaseConfigured) {
    try {
      const fromRef = doc(db, 'labs', fromLabId);
      const toRef = doc(db, 'labs', toLabId);
      const fromSnap = await getDoc(fromRef);
      if (fromSnap.exists()) {
        await updateDoc(fromRef, {
          assignedAssistantIds: arrayRemove(assistantId),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        });
      }
      await setDoc(
        toRef,
        {
          assignedAssistantIds: arrayUnion(assistantId),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Gagal memindahkan aslab/asprak di Firestore:', err);
    }
  }

  localLabsStore = localLabsStore.map((lab) => {
    if (lab.id === fromLabId) {
      return {
        ...lab,
        assignedAssistantIds: (lab.assignedAssistantIds ?? []).filter(
          (id) => id !== assistantId
        ),
        updatedAt: nowIso,
      };
    }
    if (lab.id === toLabId) {
      return {
        ...lab,
        assignedAssistantIds: Array.from(
          new Set([...(lab.assignedAssistantIds ?? []), assistantId])
        ),
        updatedAt: nowIso,
      };
    }
    return lab;
  });
  notifyLabListeners();
}

// ============================================================================
// AGREGASI DASHBOARD KEBERLANGSUNGAN LABORATORIUM (SRS-S4-02)
// ============================================================================

export type DashboardPeriod = 'day' | 'week' | 'month';

export interface LabFinancialRecord {
  id: string;
  fineId: string;
  studentId: string;
  studentName?: string;
  sessionId: string;
  sessionName: string;
  classCode?: string;
  labId?: string;
  amount: number;
  paidAt: string;
  paymentType?: string;
}

/**
 * Berlangganan real-time data keuangan denda lunas dari koleksi Firestore `fines` (`PAID`)
 * dan `payments` (`success`), dengan deduplikasi berbasis `fineId`.
 */
export function subscribePaidFinesAndPayments(
  onUpdate: (items: LabFinancialRecord[]) => void
): () => void {
  if (!isFirebaseConfigured) {
    onUpdate([]);
    return () => {};
  }

  const paidFinesMap = new Map<string, FineRecord>();
  const successPaymentsMap = new Map<string, PaymentTransaction>();

  const emitMerged = () => {
    const mergedByFineId = new Map<string, LabFinancialRecord>();

    paidFinesMap.forEach((fine) => {
      mergedByFineId.set(fine.id, {
        id: fine.id,
        fineId: fine.id,
        studentId: fine.studentId,
        studentName: fine.studentName,
        sessionId: fine.sessionId,
        sessionName: fine.sessionName,
        classCode: fine.classCode,
        labId: fine.labId,
        amount: Number(fine.amount) || 0,
        paidAt: fine.paidAt || fine.createdAt,
      });
    });

    successPaymentsMap.forEach((payment) => {
      const key = payment.fineId || payment.id;
      const existing = mergedByFineId.get(key);
      mergedByFineId.set(key, {
        id: payment.id,
        fineId: key,
        studentId: payment.studentId || existing?.studentId || '',
        studentName: existing?.studentName,
        sessionId: payment.sessionId || existing?.sessionId || '',
        sessionName: payment.sessionName || existing?.sessionName || 'Denda Praktikum',
        classCode: existing?.classCode,
        labId: existing?.labId,
        amount: Number(payment.amount ?? existing?.amount) || 0,
        paidAt: payment.updatedAt || payment.createdAt || existing?.paidAt || new Date().toISOString(),
        paymentType: payment.paymentType,
      });
    });

    const list = Array.from(mergedByFineId.values()).sort(
      (a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime()
    );
    onUpdate(list);
  };

  let unsubFines = () => {};
  let unsubPayments = () => {};

  try {
    const qFines = query(collection(db, 'fines'), where('status', '==', 'PAID'));
    unsubFines = onSnapshot(
      qFines,
      (snap) => {
        paidFinesMap.clear();
        snap.docs.forEach((d) => {
          const data = { id: d.id, ...(d.data() as Omit<FineRecord, 'id'>) };
          paidFinesMap.set(d.id, data);
        });
        emitMerged();
      },
      (err) => {
        console.warn('Dashboard paid fines listener error:', err);
        emitMerged();
      }
    );

    const qPayments = query(
      collection(db, 'payments'),
      where('status', '==', 'success')
    );
    unsubPayments = onSnapshot(
      qPayments,
      (snap) => {
        successPaymentsMap.clear();
        snap.docs.forEach((d) => {
          const data = {
            id: d.id,
            ...(d.data() as Omit<PaymentTransaction, 'id'>),
          };
          successPaymentsMap.set(data.fineId || d.id, data);
        });
        emitMerged();
      },
      (err) => {
        console.warn('Dashboard payments listener error:', err);
        emitMerged();
      }
    );
  } catch (err) {
    console.warn('Could not setup dashboard financial listeners:', err);
    onUpdate([]);
  }

  return () => {
    unsubFines();
    unsubPayments();
  };
}

function toLocalDateOnly(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Memeriksa apakah suatu tanggal (`YYYY-MM-DD` atau ISO string) masuk ke dalam periode filter dashboard.
 */
export function isDateInDashboardPeriod(
  dateOrIso: string | undefined,
  period: DashboardPeriod,
  referenceDate: Date = new Date()
): boolean {
  if (!dateOrIso) return false;

  let parsed: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOrIso.trim())) {
    const [y, m, d] = dateOrIso.trim().split('-').map(Number);
    parsed = new Date(y, m - 1, d);
  } else {
    parsed = new Date(dateOrIso);
  }

  if (Number.isNaN(parsed.getTime())) return false;

  const targetDay = toLocalDateOnly(parsed);
  const refDay = toLocalDateOnly(referenceDate);

  if (period === 'day') {
    return targetDay.getTime() === refDay.getTime();
  }

  if (period === 'week') {
    const diffDays = Math.abs(
      Math.round((targetDay.getTime() - refDay.getTime()) / (1000 * 60 * 60 * 24))
    );
    return diffDays <= 6;
  }

  // period === 'month'
  return (
    targetDay.getFullYear() === refDay.getFullYear() &&
    targetDay.getMonth() === refDay.getMonth()
  );
}

export interface LabStatusOverview {
  lab: LabLocation;
  status: 'OPEN' | 'NOT_STARTED' | 'CLOSED' | 'IDLE';
  activeSession?: PracticalSession;
  nextSession?: PracticalSession;
  lastSession?: PracticalSession;
}

export function buildLabStatusesOverview(
  labs: LabLocation[],
  sessions: PracticalSession[]
): LabStatusOverview[] {
  return labs.map((lab) => {
    const matched = sessions.filter((s) => isRoomMatchingLab(s.room, lab));
    const activeSession = matched.find((s) => s.status === 'OPEN');
    const upcomingList = matched
      .filter((s) => s.status === 'NOT_STARTED')
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const closedList = matched
      .filter((s) => s.status === 'CLOSED')
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const status: LabStatusOverview['status'] = activeSession
      ? 'OPEN'
      : upcomingList.length > 0
      ? 'NOT_STARTED'
      : closedList.length > 0
      ? 'CLOSED'
      : 'IDLE';

    return {
      lab,
      status,
      activeSession,
      nextSession: upcomingList[0],
      lastSession: closedList[0],
    };
  });
}
