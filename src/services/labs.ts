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
  writeBatch,
} from 'firebase/firestore';

import {
  generateCoursePrefix,
  isOfficialCourse,
  normalizeCourseName,
} from '@/constants/courses';
import { PracticalClass, PracticalSession } from '@/types/attendance';
import { FineRecord, PaymentTransaction } from '@/types/fine';
import { LabLocation } from '@/types/lab';
import { isRoomMatchingLab, normalizeLabRoomName } from '@/utils/geo';
import { DEFAULT_FINE_AMOUNT, DEFAULT_GRACE_PERIOD_MINUTES } from '@/utils/lateness';
import { isSessionMissed } from '@/store/rules';
import { getDemoAccounts } from './auth';
import { db, isFirebaseConfigured } from './firebase';
import { upsertLocalClassStore } from './sessions';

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
  courseName?: string;
  classCode?: string;
}

export interface BulkAssistantRowInput {
  assistantName: string;
  assistantCode: string;
  email: string;
  courseName?: string;
  classCode?: string;
}

export interface BulkClassFilter {
  courseFilter?: string;
  onlyOpen?: boolean;
  searchQuery?: string;
}

export interface BulkClassDistributionOptions {
  requireRowClassMatch?: boolean;
}

/**
 * Memfilter daftar kelas target untuk mode upload "Semua Kelas"
 * berdasarkan mata kuliah, status aktif kelas, dan kata kunci pencarian.
 */
export function filterClassesForBulkTarget(
  classes: PracticalClass[],
  filter: BulkClassFilter
): PracticalClass[] {
  const normalizedCourse =
    filter.courseFilter && filter.courseFilter !== 'ALL'
      ? normalizeCourseName(filter.courseFilter).toLowerCase()
      : '';
  const queryText = (filter.searchQuery ?? '').trim().toLowerCase();

  return classes.filter((cls) => {
    if (filter.onlyOpen && cls.isOpen === false) {
      return false;
    }
    if (normalizedCourse) {
      const clsCourse = normalizeCourseName(cls.courseName).toLowerCase();
      if (clsCourse !== normalizedCourse) return false;
    }
    if (queryText) {
      const haystack = `${cls.courseName} ${cls.classCode} ${cls.room}`.toLowerCase();
      if (!haystack.includes(queryText)) return false;
    }
    return true;
  });
}

async function resolveOrCreateMemberUser(params: {
  role: 'STUDENT' | 'ASSISTANT';
  name: string;
  identifier: string;
  email: string;
  classCode?: string;
}): Promise<{ uid: string; created: boolean }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const cleanIdentifier = params.identifier.trim();
  const cleanName = params.name.trim();
  const normalizedClassCode = params.classCode?.trim().toUpperCase();

  if (isFirebaseConfigured) {
    try {
      // 1. Cari berdasar email di koleksi users
      const qEmail = query(
        collection(db, 'users'),
        where('email', '==', normalizedEmail)
      );
      const emailSnap = await getDocs(qEmail);
      if (!emailSnap.empty) {
        const existingUid = emailSnap.docs[0].id;
        if (normalizedClassCode) {
          await setDoc(
            doc(db, 'users', existingUid),
            { enrolledClasses: arrayUnion(normalizedClassCode) },
            { merge: true }
          );
        }
        return { uid: existingUid, created: false };
      }

      // 2. Cari berdasar NIM / Kode Asisten
      const qIdf = query(
        collection(db, 'users'),
        where('identifier', '==', cleanIdentifier)
      );
      const idfSnap = await getDocs(qIdf);
      if (!idfSnap.empty) {
        const existingUid = idfSnap.docs[0].id;
        if (normalizedClassCode) {
          await setDoc(
            doc(db, 'users', existingUid),
            { enrolledClasses: arrayUnion(normalizedClassCode) },
            { merge: true }
          );
        }
        return { uid: existingUid, created: false };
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
          enrolledClasses: normalizedClassCode ? [normalizedClassCode] : [],
          createdAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return { uid: newUid, created: true };
    } catch (err) {
      console.warn('Gagal menyinkronkan user anggota ke Firestore:', err);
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

interface BatchWriteOp {
  ref: ReturnType<typeof doc>;
  data: Record<string, any>;
}

async function commitBatchOperations(ops: BatchWriteOp[]): Promise<void> {
  if (!isFirebaseConfigured || ops.length === 0) return;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    ops.slice(i, i + CHUNK_SIZE).forEach((op) => {
      batch.set(op.ref, op.data, { merge: true });
    });
    await batch.commit();
  }
}

async function loadExistingUsersIndex(): Promise<{
  byEmail: Map<string, string>;
  byIdentifier: Map<string, string>;
  byIdentifierProfile: Map<string, { uid: string; name: string }>;
}> {
  const byEmail = new Map<string, string>();
  const byIdentifier = new Map<string, string>();
  const byIdentifierProfile = new Map<string, { uid: string; name: string }>();

  getDemoAccounts().forEach((acc) => {
    const email = (acc.email || '').trim().toLowerCase();
    const identifier = (acc.identifier || '').trim().toUpperCase();
    if (email) byEmail.set(email, acc.uid);
    if (identifier) {
      byIdentifier.set(identifier, acc.uid);
      byIdentifierProfile.set(identifier, { uid: acc.uid, name: acc.name });
    }
  });

  if (isFirebaseConfigured) {
    try {
      const snap = await getDocs(collection(db, 'users'));
      snap.docs.forEach((d) => {
        const data = d.data() as Record<string, any>;
        const email = String(data.email || '').trim().toLowerCase();
        const identifier = String(data.identifier || '').trim().toUpperCase();
        const name = String(data.name || '').trim();
        if (email) byEmail.set(email, d.id);
        if (identifier) {
          byIdentifier.set(identifier, d.id);
          if (name) {
            byIdentifierProfile.set(identifier, { uid: d.id, name });
          }
        }
      });
    } catch (err) {
      console.warn('Gagal membaca indeks users Firestore:', err);
    }
  }

  return { byEmail, byIdentifier, byIdentifierProfile };
}

function resolveTargetClassForRow(
  targetClasses: PracticalClass[],
  row: { courseName?: string; classCode?: string },
  rowIndex: number,
  requireRowClassMatch?: boolean
): PracticalClass | null {
  if (targetClasses.length === 0) return null;

  const rawCourse = row.courseName?.trim() || '';
  const normCourse = rawCourse ? normalizeCourseName(rawCourse).toLowerCase() : '';
  const normCode = (row.classCode?.trim() || '').toUpperCase();

  if (normCourse && normCode) {
    const exactMatch = targetClasses.find(
      (c) =>
        normalizeCourseName(c.courseName).toLowerCase() === normCourse &&
        c.classCode.trim().toUpperCase() === normCode
    );
    return exactMatch ?? null;
  }

  if (normCode) {
    const codeMatches = targetClasses.filter(
      (c) => c.classCode.trim().toUpperCase() === normCode
    );
    if (codeMatches.length > 0) {
      return codeMatches[rowIndex % codeMatches.length];
    }
    return null;
  }

  if (normCourse) {
    const courseMatches = targetClasses.filter(
      (c) => normalizeCourseName(c.courseName).toLowerCase() === normCourse
    );
    if (courseMatches.length > 0) {
      return courseMatches[rowIndex % courseMatches.length];
    }
    return null;
  }

  if (requireRowClassMatch) {
    return null;
  }

  return targetClasses[rowIndex % targetClasses.length];
}

interface NormalizedMemberRow {
  name: string;
  identifier: string;
  email: string;
  courseName?: string;
  classCode?: string;
}

async function distributeMembersAcrossClasses(params: {
  role: 'STUDENT' | 'ASSISTANT';
  targetClasses: PracticalClass[];
  rows: NormalizedMemberRow[];
  updatedBy?: string;
  options?: BulkClassDistributionOptions;
}): Promise<{
  addedCount: number;
  createdUsersCount: number;
  updatedClassesCount: number;
  skippedCount: number;
  memberIds: string[];
}> {
  const { role, targetClasses, rows, updatedBy, options } = params;
  if (targetClasses.length === 0) {
    throw new Error('Tidak ada kelas tujuan yang memenuhi filter.');
  }

  const { byEmail, byIdentifier } = await loadExistingUsersIndex();
  const nowIso = new Date().toISOString();
  const prefix = role === 'STUDENT' ? 'stu' : 'ast';

  const userAgg = new Map<
    string,
    {
      uid: string;
      name: string;
      email: string;
      identifier: string;
      enrolledClasses: Set<string>;
      isNew: boolean;
    }
  >();
  const classAgg = new Map<
    string,
    {
      cls: PracticalClass;
      memberIds: string[];
      memberNames: string[];
    }
  >();
  const labAgg = new Map<string, Set<string>>();

  let createdUsersCount = 0;
  let skippedCount = 0;

  rows.forEach((row, index) => {
    const cleanName = row.name.trim();
    const cleanIdentifier =
      role === 'ASSISTANT'
        ? row.identifier.trim().toUpperCase()
        : row.identifier.trim();
    const normalizedEmail = row.email.trim().toLowerCase();
    if (!cleanName || !cleanIdentifier || !normalizedEmail) return;

    const matchedClass = resolveTargetClassForRow(
      targetClasses,
      row,
      index,
      options?.requireRowClassMatch
    );
    if (!matchedClass) {
      skippedCount++;
      return;
    }

    const slug = cleanIdentifier.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let uid =
      byEmail.get(normalizedEmail) ||
      byIdentifier.get(cleanIdentifier.toUpperCase());
    let isNew = false;
    if (!uid) {
      uid = isFirebaseConfigured
        ? `aslab-${prefix}-${slug || `${Date.now()}-${index}`}`
        : `local-${role.toLowerCase()}-${slug || `${Date.now()}-${index}`}`;
      byEmail.set(normalizedEmail, uid);
      byIdentifier.set(cleanIdentifier.toUpperCase(), uid);
      isNew = true;
      createdUsersCount++;
    }

    const classCode = matchedClass.classCode.trim().toUpperCase();
    const userEntry = userAgg.get(uid) || {
      uid,
      name: cleanName,
      email: normalizedEmail,
      identifier: cleanIdentifier,
      enrolledClasses: new Set<string>(),
      isNew,
    };
    if (classCode) {
      userEntry.enrolledClasses.add(classCode);
    }
    userAgg.set(uid, userEntry);

    const clsEntry = classAgg.get(matchedClass.id) || {
      cls: matchedClass,
      memberIds: [],
      memberNames: [],
    };
    if (!clsEntry.memberIds.includes(uid)) {
      clsEntry.memberIds.push(uid);
      clsEntry.memberNames.push(cleanName);
    }
    classAgg.set(matchedClass.id, clsEntry);

    const matchingLab = localLabsStore.find((lab) =>
      isRoomMatchingLab(matchedClass.room, lab)
    );
    if (matchingLab) {
      const labSet = labAgg.get(matchingLab.id) || new Set<string>();
      labSet.add(uid);
      labAgg.set(matchingLab.id, labSet);
    }
  });

  const resolvedIds = Array.from(userAgg.keys());
  if (resolvedIds.length === 0) {
    return {
      addedCount: 0,
      createdUsersCount: 0,
      updatedClassesCount: 0,
      skippedCount,
      memberIds: [],
    };
  }

  if (isFirebaseConfigured) {
    const ops: BatchWriteOp[] = [];

    userAgg.forEach((u) => {
      const userData: Record<string, any> = {
        email: u.email,
        name: u.name,
        role,
        identifier: u.identifier,
        approvalStatus: 'APPROVED',
        updatedAt: nowIso,
      };
      if (u.isNew) userData.createdAt = nowIso;
      if (u.enrolledClasses.size > 0) {
        userData.enrolledClasses = arrayUnion(...Array.from(u.enrolledClasses));
      }
      ops.push({ ref: doc(db, 'users', u.uid), data: userData });
    });

    classAgg.forEach(({ cls, memberIds, memberNames }) => {
      const classCode = cls.classCode.trim().toUpperCase();
      const baseData: Record<string, any> = {
        id: cls.id,
        courseName: normalizeCourseName(cls.courseName),
        classCode,
        room: cls.room || 'Lab Informatika',
        isOpen: cls.isOpen ?? true,
        updatedBy: updatedBy || 'Asisten Laboratorium',
        updatedAt: nowIso,
      };
      if (role === 'STUDENT') {
        baseData.studentIds = arrayUnion(...memberIds);
      } else {
        const mergedAssistantIds = Array.from(
          new Set([...(cls.assistantIds ?? []), ...memberIds])
        );
        const mergedAssistantNames = Array.from(
          new Set([...(cls.assistantNames ?? []), ...memberNames])
        );
        baseData.assistantId = cls.assistantId || mergedAssistantIds[0] || '';
        baseData.assistantName = mergedAssistantNames.join(', ');
        baseData.assistantIds = arrayUnion(...memberIds);
        baseData.assistantNames = arrayUnion(...memberNames);
      }
      ops.push({ ref: doc(db, 'classes', cls.id), data: baseData });
    });

    labAgg.forEach((uids, targetLabId) => {
      const idsArr = Array.from(uids);
      ops.push({
        ref: doc(db, 'labs', targetLabId),
        data:
          role === 'STUDENT'
            ? {
                assignedStudentIds: arrayUnion(...idsArr),
                updatedBy: updatedBy || 'Asisten Laboratorium',
                updatedAt: nowIso,
              }
            : {
                assignedAssistantIds: arrayUnion(...idsArr),
                updatedBy: updatedBy || 'Asisten Laboratorium',
                updatedAt: nowIso,
              },
      });
    });

    await commitBatchOperations(ops);
  }

  if (labAgg.size > 0) {
    localLabsStore = localLabsStore.map((lab) => {
      const newUids = labAgg.get(lab.id);
      if (!newUids) return lab;
      const newArr = Array.from(newUids);
      return role === 'STUDENT'
        ? {
            ...lab,
            assignedStudentIds: Array.from(
              new Set([...(lab.assignedStudentIds ?? []), ...newArr])
            ),
            updatedBy: updatedBy || lab.updatedBy,
            updatedAt: nowIso,
          }
        : {
            ...lab,
            assignedAssistantIds: Array.from(
              new Set([...(lab.assignedAssistantIds ?? []), ...newArr])
            ),
            updatedBy: updatedBy || lab.updatedBy,
            updatedAt: nowIso,
          };
    });
    notifyLabListeners();
  }

  return {
    addedCount: resolvedIds.length,
    createdUsersCount,
    updatedClassesCount: classAgg.size,
    skippedCount,
    memberIds: resolvedIds,
  };
}

/**
 * Menambahkan 1 atau banyak praktikan ke satu atau banyak kelas target (`classes`).
 */
export async function insertStudentsToClasses(
  targetClasses: PracticalClass[],
  rows: BulkStudentRowInput[],
  updatedBy?: string,
  options?: BulkClassDistributionOptions
): Promise<{
  addedCount: number;
  createdUsersCount: number;
  updatedClassesCount: number;
  skippedCount: number;
  studentIds: string[];
}> {
  const res = await distributeMembersAcrossClasses({
    role: 'STUDENT',
    targetClasses,
    rows: rows.map((r) => ({
      name: r.studentName,
      identifier: r.studentNim,
      email: r.email,
      courseName: r.courseName,
      classCode: r.classCode,
    })),
    updatedBy,
    options,
  });
  return {
    addedCount: res.addedCount,
    createdUsersCount: res.createdUsersCount,
    updatedClassesCount: res.updatedClassesCount,
    skippedCount: res.skippedCount,
    studentIds: res.memberIds,
  };
}

export interface BulkClassRowInput {
  courseName: string;
  classCode: string;
  room: string;
  assistantCode?: string;
  assistantId?: string;
  assistantName?: string;
  isOpen?: boolean | string;
}

function parseOptionalClassOpen(
  raw: boolean | string | undefined,
  fallback: boolean
): boolean {
  if (typeof raw === 'boolean') return raw;
  const text = (raw || '').trim().toLowerCase();
  if (!text) return fallback;
  if (['false', '0', 'tutup', 'closed', 'no'].includes(text)) return false;
  if (['true', '1', 'buka', 'open', 'yes'].includes(text)) return true;
  return fallback;
}

/**
 * Menambahkan atau memperbarui 1 atau banyak kelas praktikum (`classes`)
 * melalui Single Insert maupun Bulk Insert Aslab.
 */
export async function upsertClassesBulk(params: {
  rows: BulkClassRowInput[];
  existingClasses: PracticalClass[];
  updatedBy?: string;
}): Promise<{
  insertedCount: number;
  updatedCount: number;
  classes: PracticalClass[];
}> {
  const { rows, existingClasses, updatedBy } = params;
  if (rows.length === 0) {
    throw new Error('Tidak ada data kelas untuk disimpan.');
  }

  const { byIdentifierProfile } = await loadExistingUsersIndex();
  const nowIso = new Date().toISOString();
  const ops: BatchWriteOp[] = [];
  const labAssistantAdds = new Map<string, Set<string>>();
  const savedClasses: PracticalClass[] = [];

  let insertedCount = 0;
  let updatedCount = 0;

  rows.forEach((row, index) => {
    const courseName = normalizeCourseName(row.courseName);
    if (!courseName || !isOfficialCourse(courseName)) {
      throw new Error(
        `Baris ${index + 1}: "${row.courseName}" bukan salah satu dari 12 mata kuliah resmi.`
      );
    }

    const classCode = row.classCode.trim().toUpperCase();
    if (!classCode) {
      throw new Error(`Baris ${index + 1}: Kode kelas wajib diisi.`);
    }

    const room = normalizeLabRoomName(row.room);
    if (!room) {
      throw new Error(`Baris ${index + 1}: Ruangan / Lab wajib diisi.`);
    }

    const existing = existingClasses.find(
      (c) =>
        normalizeCourseName(c.courseName).toLowerCase() === courseName.toLowerCase() &&
        c.classCode.trim().toUpperCase() === classCode
    );

    const prefix = generateCoursePrefix(courseName);
    const codeSlug = classCode.replace(/[^A-Z0-9]+/g, '').toLowerCase() || `${index + 1}`;
    const classId = existing?.id || `class-${prefix.toLowerCase()}-${codeSlug}`;

    let resolvedAssistantId = existing?.assistantId || '';
    let resolvedAssistantName = existing?.assistantName || 'Belum Ditugaskan';
    let resolvedAssistantIds = existing?.assistantIds ?? [];
    let resolvedAssistantNames = existing?.assistantNames ?? [];

    if (row.assistantId !== undefined) {
      resolvedAssistantId = row.assistantId;
      resolvedAssistantName =
        row.assistantId && row.assistantName
          ? row.assistantName
          : 'Belum Ditugaskan';
      resolvedAssistantIds = row.assistantId ? [row.assistantId] : [];
      resolvedAssistantNames =
        row.assistantId && row.assistantName ? [row.assistantName] : [];
    } else if (row.assistantCode && row.assistantCode.trim()) {
      const astProfile = byIdentifierProfile.get(row.assistantCode.trim().toUpperCase());
      if (astProfile) {
        resolvedAssistantId = astProfile.uid;
        resolvedAssistantName = astProfile.name;
        resolvedAssistantIds = Array.from(
          new Set([...resolvedAssistantIds, astProfile.uid])
        );
        resolvedAssistantNames = Array.from(
          new Set([...resolvedAssistantNames, astProfile.name])
        );
      }
    }

    const randDigits = String(100 + ((index * 37 + classCode.charCodeAt(0)) % 899));
    const studentJoinCode =
      existing?.studentJoinCode || `${prefix}-${classCode.replace(/[^A-Z0-9]/g, '')}-${randDigits}`;
    const assistantInviteCode =
      existing?.assistantInviteCode ||
      `ASP-${prefix}-${classCode.replace(/[^A-Z0-9]/g, '')}-${randDigits}`;
    const isOpen = parseOptionalClassOpen(row.isOpen, existing?.isOpen ?? true);

    const nextClass: PracticalClass = {
      id: classId,
      courseName,
      classCode,
      room,
      assistantId: resolvedAssistantId,
      assistantName: resolvedAssistantName,
      assistantIds: resolvedAssistantIds,
      assistantNames: resolvedAssistantNames,
      studentJoinCode,
      assistantInviteCode,
      studentIds: existing?.studentIds ?? [],
      isOpen,
      createdAt: existing?.createdAt || nowIso,
    };

    if (existing) {
      updatedCount++;
    } else {
      insertedCount++;
    }
    savedClasses.push(nextClass);

    ops.push({
      ref: doc(db, 'classes', classId),
      data: {
        ...nextClass,
        updatedBy: updatedBy || 'Asisten Laboratorium',
        updatedAt: nowIso,
      },
    });

    if (resolvedAssistantId) {
      const matchedLab = localLabsStore.find((l) => isRoomMatchingLab(room, l));
      if (matchedLab) {
        const set = labAssistantAdds.get(matchedLab.id) || new Set<string>();
        set.add(resolvedAssistantId);
        labAssistantAdds.set(matchedLab.id, set);
      }
    }
  });

  labAssistantAdds.forEach((uids, labId) => {
    ops.push({
      ref: doc(db, 'labs', labId),
      data: {
        assignedAssistantIds: arrayUnion(...Array.from(uids)),
        updatedBy: updatedBy || 'Asisten Laboratorium',
        updatedAt: nowIso,
      },
    });
  });

  if (isFirebaseConfigured) {
    await commitBatchOperations(ops);
  }

  savedClasses.forEach((cls) => upsertLocalClassStore(cls));

  if (labAssistantAdds.size > 0) {
    localLabsStore = localLabsStore.map((lab) => {
      const adds = labAssistantAdds.get(lab.id);
      if (!adds) return lab;
      return {
        ...lab,
        assignedAssistantIds: Array.from(
          new Set([...(lab.assignedAssistantIds ?? []), ...Array.from(adds)])
        ),
        updatedBy: updatedBy || lab.updatedBy,
        updatedAt: nowIso,
      };
    });
    notifyLabListeners();
  }

  return { insertedCount, updatedCount, classes: savedClasses };
}

/**
 * Menambahkan 1 praktikan ke satu kelas target (`classes`).
 */
export async function insertStudentsToClass(
  targetClass: PracticalClass,
  rows: BulkStudentRowInput[],
  updatedBy?: string
): Promise<{
  addedCount: number;
  createdUsersCount: number;
  skippedCount: number;
  studentIds: string[];
}> {
  if (!targetClass?.id) throw new Error('Kelas tujuan wajib dipilih.');
  const res = await insertStudentsToClasses([targetClass], rows, updatedBy);
  return {
    addedCount: res.addedCount,
    createdUsersCount: res.createdUsersCount,
    skippedCount: res.skippedCount,
    studentIds: res.studentIds,
  };
}

/**
 * Menambahkan 1 atau banyak asprak ke satu atau banyak kelas target (`classes`).
 */
export async function insertAssistantsToClasses(
  targetClasses: PracticalClass[],
  rows: BulkAssistantRowInput[],
  updatedBy?: string,
  options?: BulkClassDistributionOptions
): Promise<{
  addedCount: number;
  createdUsersCount: number;
  updatedClassesCount: number;
  skippedCount: number;
  assistantIds: string[];
}> {
  const res = await distributeMembersAcrossClasses({
    role: 'ASSISTANT',
    targetClasses,
    rows: rows.map((r) => ({
      name: r.assistantName,
      identifier: r.assistantCode,
      email: r.email,
      courseName: r.courseName,
      classCode: r.classCode,
    })),
    updatedBy,
    options,
  });
  return {
    addedCount: res.addedCount,
    createdUsersCount: res.createdUsersCount,
    updatedClassesCount: res.updatedClassesCount,
    skippedCount: res.skippedCount,
    assistantIds: res.memberIds,
  };
}

/**
 * Menambahkan 1 atau banyak asprak ke satu kelas target (`classes`).
 */
export async function insertAssistantsToClass(
  targetClass: PracticalClass,
  rows: BulkAssistantRowInput[],
  updatedBy?: string
): Promise<{
  addedCount: number;
  createdUsersCount: number;
  skippedCount: number;
  assistantIds: string[];
}> {
  if (!targetClass?.id) throw new Error('Kelas tujuan wajib dipilih.');
  const res = await insertAssistantsToClasses([targetClass], rows, updatedBy);
  return {
    addedCount: res.addedCount,
    createdUsersCount: res.createdUsersCount,
    skippedCount: res.skippedCount,
    assistantIds: res.assistantIds,
  };
}

async function syncLabsAfterClassTransfer(params: {
  memberId: string;
  role: 'STUDENT' | 'ASSISTANT';
  fromClass: PracticalClass;
  toClass: PracticalClass;
  allClasses: PracticalClass[];
  labs: LabLocation[];
  updatedBy?: string;
  nowIso: string;
}): Promise<void> {
  const { memberId, role, fromClass, toClass, allClasses, labs, updatedBy, nowIso } = params;
  const fromLab = labs.find((l) => isRoomMatchingLab(fromClass.room, l));
  const toLab = labs.find((l) => isRoomMatchingLab(toClass.room, l));

  const fieldName = role === 'STUDENT' ? 'assignedStudentIds' : 'assignedAssistantIds';

  // Cek apakah anggota masih punya kelas lain di lab asal setelah dipindahkan
  const stillInFromLab = fromLab
    ? allClasses.some((c) => {
        if (c.id === fromClass.id || !isRoomMatchingLab(c.room, fromLab)) return false;
        if (c.id === toClass.id) return true;
        if (role === 'STUDENT') {
          return (c.studentIds ?? []).includes(memberId);
        }
        const astIds = c.assistantIds ?? (c.assistantId ? [c.assistantId] : []);
        return astIds.includes(memberId);
      })
    : false;

  const shouldRemoveFromSourceLab =
    Boolean(fromLab) && fromLab!.id !== toLab?.id && !stillInFromLab;

  if (isFirebaseConfigured) {
    if (shouldRemoveFromSourceLab && fromLab) {
      await updateDoc(doc(db, 'labs', fromLab.id), {
        [fieldName]: arrayRemove(memberId),
        updatedBy: updatedBy || 'Asisten Laboratorium',
        updatedAt: nowIso,
      }).catch(() => {});
    }
    if (toLab) {
      await setDoc(
        doc(db, 'labs', toLab.id),
        {
          [fieldName]: arrayUnion(memberId),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        },
        { merge: true }
      ).catch(() => {});
    }
  }

  localLabsStore = localLabsStore.map((lab) => {
    const currentList =
      role === 'STUDENT'
        ? lab.assignedStudentIds ?? []
        : lab.assignedAssistantIds ?? [];
    if (shouldRemoveFromSourceLab && fromLab && lab.id === fromLab.id) {
      return {
        ...lab,
        [fieldName]: currentList.filter((id) => id !== memberId),
        updatedAt: nowIso,
      };
    }
    if (toLab && lab.id === toLab.id) {
      return {
        ...lab,
        [fieldName]: Array.from(new Set([...currentList, memberId])),
        updatedAt: nowIso,
      };
    }
    return lab;
  });
  notifyLabListeners();
}

/**
 * Memindahkan 1 praktikan antar kelas praktikum (beserta sinkronisasi enrolledClasses & lab terkait,
 * TANPA perpindahan jadwal sesi).
 */
export async function transferStudentBetweenClasses(params: {
  studentId: string;
  fromClass: PracticalClass;
  toClass: PracticalClass;
  allClasses: PracticalClass[];
  labs: LabLocation[];
  updatedBy?: string;
}): Promise<void> {
  const { studentId, fromClass, toClass, allClasses, labs, updatedBy } = params;
  if (!studentId || !fromClass?.id || !toClass?.id) {
    throw new Error('Data praktikan, kelas asal, dan kelas tujuan wajib diisi.');
  }
  if (fromClass.id === toClass.id) {
    throw new Error('Kelas tujuan harus berbeda dari kelas asal.');
  }

  const nowIso = new Date().toISOString();
  const fromCode = fromClass.classCode.trim().toUpperCase();
  const toCode = toClass.classCode.trim().toUpperCase();

  const stillHasFromCodeElsewhere = allClasses.some(
    (c) =>
      c.id !== fromClass.id &&
      c.classCode.trim().toUpperCase() === fromCode &&
      (c.id === toClass.id || (c.studentIds ?? []).includes(studentId))
  );

  if (isFirebaseConfigured) {
    await updateDoc(doc(db, 'classes', fromClass.id), {
      studentIds: arrayRemove(studentId),
      updatedBy: updatedBy || 'Asisten Laboratorium',
      updatedAt: nowIso,
    }).catch(() => {});

    await setDoc(
      doc(db, 'classes', toClass.id),
      {
        studentIds: arrayUnion(studentId),
        updatedBy: updatedBy || 'Asisten Laboratorium',
        updatedAt: nowIso,
      },
      { merge: true }
    );

    const userRef = doc(db, 'users', studentId);
    const userSnap = await getDoc(userRef).catch(() => null);
    if (userSnap?.exists()) {
      if (!stillHasFromCodeElsewhere && fromCode !== toCode) {
        await updateDoc(userRef, {
          enrolledClasses: arrayRemove(fromCode),
          updatedAt: nowIso,
        }).catch(() => {});
      }
      if (toCode) {
        await updateDoc(userRef, {
          enrolledClasses: arrayUnion(toCode),
          updatedAt: nowIso,
        }).catch(() => {});
      }
    }
  }

  upsertLocalClassStore({
    ...fromClass,
    studentIds: (fromClass.studentIds ?? []).filter((id) => id !== studentId),
  });
  upsertLocalClassStore({
    ...toClass,
    studentIds: Array.from(new Set([...(toClass.studentIds ?? []), studentId])),
  });

  await syncLabsAfterClassTransfer({
    memberId: studentId,
    role: 'STUDENT',
    fromClass,
    toClass,
    allClasses,
    labs,
    updatedBy,
    nowIso,
  });
}

/**
 * Memindahkan 1 aslab / asprak antar kelas praktikum (beserta sinkronisasi lab terkait,
 * TANPA perpindahan jadwal sesi).
 */
export async function transferAssistantBetweenClasses(params: {
  assistantId: string;
  assistantName: string;
  fromClass: PracticalClass;
  toClass: PracticalClass;
  allClasses: PracticalClass[];
  labs: LabLocation[];
  updatedBy?: string;
}): Promise<void> {
  const {
    assistantId,
    assistantName,
    fromClass,
    toClass,
    allClasses,
    labs,
    updatedBy,
  } = params;
  if (!assistantId || !fromClass?.id || !toClass?.id) {
    throw new Error('Data aslab/asprak, kelas asal, dan kelas tujuan wajib diisi.');
  }
  if (fromClass.id === toClass.id) {
    throw new Error('Kelas tujuan harus berbeda dari kelas asal.');
  }

  const nowIso = new Date().toISOString();

  // Hitung ulang daftar asisten di kelas asal
  const existingFromIds =
    fromClass.assistantIds && fromClass.assistantIds.length > 0
      ? fromClass.assistantIds
      : fromClass.assistantId
      ? [fromClass.assistantId]
      : [];
  const existingFromNames =
    fromClass.assistantNames && fromClass.assistantNames.length > 0
      ? fromClass.assistantNames
      : fromClass.assistantName && fromClass.assistantName !== 'Belum Ditugaskan'
      ? [fromClass.assistantName]
      : [];

  const nextFromPairs = existingFromIds
    .map((id, idx) => ({ id, name: existingFromNames[idx] || '' }))
    .filter((entry) => entry.id !== assistantId);

  const nextFromIds = nextFromPairs.map((p) => p.id);
  const nextFromNames = nextFromPairs.map((p) => p.name).filter(Boolean);
  const nextFromPrimaryId = nextFromIds[0] || '';
  const nextFromPrimaryName =
    nextFromNames.length > 0 ? nextFromNames.join(', ') : 'Belum Ditugaskan';

  // Hitung ulang daftar asisten di kelas tujuan
  const existingToIds =
    toClass.assistantIds && toClass.assistantIds.length > 0
      ? toClass.assistantIds
      : toClass.assistantId
      ? [toClass.assistantId]
      : [];
  const existingToNames =
    toClass.assistantNames && toClass.assistantNames.length > 0
      ? toClass.assistantNames
      : toClass.assistantName && toClass.assistantName !== 'Belum Ditugaskan'
      ? [toClass.assistantName]
      : [];

  const nextToIds = Array.from(new Set([...existingToIds, assistantId]));
  const nextToNames = Array.from(
    new Set([...existingToNames, assistantName].filter(Boolean))
  );
  const nextToPrimaryId = toClass.assistantId || assistantId;
  const nextToPrimaryName =
    nextToNames.length > 0 ? nextToNames.join(', ') : assistantName;

  if (isFirebaseConfigured) {
    await setDoc(
      doc(db, 'classes', fromClass.id),
      {
        assistantId: nextFromPrimaryId,
        assistantName: nextFromPrimaryName,
        assistantIds: nextFromIds,
        assistantNames: nextFromNames,
        updatedBy: updatedBy || 'Asisten Laboratorium',
        updatedAt: nowIso,
      },
      { merge: true }
    );

    await setDoc(
      doc(db, 'classes', toClass.id),
      {
        assistantId: nextToPrimaryId,
        assistantName: nextToPrimaryName,
        assistantIds: nextToIds,
        assistantNames: nextToNames,
        updatedBy: updatedBy || 'Asisten Laboratorium',
        updatedAt: nowIso,
      },
      { merge: true }
    );
  }

  upsertLocalClassStore({
    ...fromClass,
    assistantId: nextFromPrimaryId,
    assistantName: nextFromPrimaryName,
    assistantIds: nextFromIds,
    assistantNames: nextFromNames,
  });
  upsertLocalClassStore({
    ...toClass,
    assistantId: nextToPrimaryId,
    assistantName: nextToPrimaryName,
    assistantIds: nextToIds,
    assistantNames: nextToNames,
  });

  await syncLabsAfterClassTransfer({
    memberId: assistantId,
    role: 'ASSISTANT',
    fromClass,
    toClass,
    allClasses,
    labs,
    updatedBy,
    nowIso,
  });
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
      .filter((s) => s.status === 'NOT_STARTED' && !isSessionMissed(s))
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
