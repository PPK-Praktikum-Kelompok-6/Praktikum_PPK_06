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

<<<<<<< HEAD
import {
  generateCoursePrefix,
  getCourseSemester,
  normalizeCourseName,
} from '@/constants/courses';
import { DEFAULT_CLASSES } from '@/data/mockData';
import { PracticalSession } from '@/types/attendance';
=======
import { normalizeCourseName } from '@/constants/courses';
import { PracticalClass, PracticalSession } from '@/types/attendance';
>>>>>>> main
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
<<<<<<< HEAD
  semester?: number | string;
  courseName?: string;
  classCode?: string;
  labRoom?: string;
=======
  courseName?: string;
  classCode?: string;
>>>>>>> main
}

export interface BulkAssistantRowInput {
  assistantName: string;
  assistantCode: string;
  email: string;
<<<<<<< HEAD
  semester?: number | string;
  courseName?: string;
  classCode?: string;
  labRoom?: string;
=======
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
>>>>>>> main
}

export interface BulkAslabRowInput {
  aslabName: string;
  aslabCode: string;
  email: string;
<<<<<<< HEAD
  managedLab?: string;
  periodScope?: string;
}

export interface DistributionBranchTarget {
  semester: number;
  courseName: string;
  classCode: string;
  labId?: string;
  labRoom?: string;
}

export interface BulkMemberInsertOptions {
  autoDistributeTargets?: DistributionBranchTarget[];
  forceAutoDistribute?: boolean;
  defaultSemester?: number;
  fallbackCourseName?: string;
  fallbackClassCode?: string;
}

function buildDeterministicClassCodes(
  classDocId: string,
  courseName: string,
  classCode: string
): { studentJoinCode: string; assistantInviteCode: string } {
  const prefix = generateCoursePrefix(courseName || 'Praktikum');
  const cleanCode = classCode.trim().toUpperCase();
  let hashNum = 100;
  const seed = `${classDocId}-${prefix}-${cleanCode}`;
  for (let i = 0; i < seed.length; i++) {
    hashNum = (hashNum * 31 + seed.charCodeAt(i)) % 900;
=======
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
>>>>>>> main
  }
  const d1 = String(100 + Math.abs(hashNum));
  const d2 = String(100 + ((Math.abs(hashNum) + 137) % 900));
  return {
    studentJoinCode: `${prefix}-${cleanCode}-${d1}`,
    assistantInviteCode: `ASP-${prefix}-${cleanCode}-${d2}`,
  };
}

function resolveLabForRow(
  fallbackLabId: string,
  labRoom?: string,
  courseName?: string
): LabLocation | undefined {
  if (labRoom) {
    const byRoom = localLabsStore.find(
      (l) =>
        isRoomMatchingLab(labRoom, l) ||
        l.name.toLowerCase() === labRoom.trim().toLowerCase()
    );
    if (byRoom) return byRoom;
  }
  if (courseName) {
    const norm = normalizeCourseName(courseName).toLowerCase();
    const byCourse = localLabsStore.find(
      (l) => normalizeCourseName(l.courseName || '').toLowerCase() === norm
    );
    if (byCourse) return byCourse;
  }
  return localLabsStore.find((l) => l.id === fallbackLabId) || localLabsStore[0];
}

async function commitBatchOperations(
  ops: { ref: ReturnType<typeof doc>; data: Record<string, any> }[]
): Promise<void> {
interface BatchWriteOp {
  ref: ReturnType<typeof doc>;
  data: Record<string, any>;
}

async function commitBatchOperations(ops: BatchWriteOp[]): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    slice.forEach((op) => {
      batch.set(op.ref, op.data, { merge: true });
    });
    await batch.commit();
  }
}

async function loadExistingUsersIndex(): Promise<{
  byEmail: Map<string, string>;
  byIdentifier: Map<string, string>;
}> {
  const byEmail = new Map<string, string>();
  const byIdentifier = new Map<string, string>();
  if (!isFirebaseConfigured) return { byEmail, byIdentifier };

  try {
    const snap = await getDocs(collection(db, 'users'));
    snap.docs.forEach((d) => {
      const data = d.data() as { email?: string; identifier?: string };
      if (data.email) {
        byEmail.set(data.email.trim().toLowerCase(), d.id);
      }
      if (data.identifier) {
        byIdentifier.set(data.identifier.trim().toUpperCase(), d.id);
      }
    });
  } catch (err) {
    console.warn('Gagal membaca indeks users Firestore:', err);
  }
  return { byEmail, byIdentifier };
}

async function loadExistingClassesIndex(): Promise<
  Map<string, { id: string; data: Record<string, any> }>
> {
  const byCourseBranch = new Map<string, { id: string; data: Record<string, any> }>();

  DEFAULT_CLASSES.forEach((cls) => {
    if (!cls.courseName || !cls.classCode) return;
    const key = `${normalizeCourseName(cls.courseName).toLowerCase()}::${cls.classCode.trim().toUpperCase()}`;
    byCourseBranch.set(key, { id: cls.id, data: { ...cls } });
  });

  if (isFirebaseConfigured) {
    try {
      const snap = await getDocs(collection(db, 'classes'));
      snap.docs.forEach((d) => {
        const data = d.data() as Record<string, any>;
        const course = normalizeCourseName(data.courseName || '').toLowerCase();
        const code = String(data.classCode || '').trim().toUpperCase();
        if (course && code) {
          byCourseBranch.set(`${course}::${code}`, { id: d.id, data });
        }
      });
    } catch (err) {
      console.warn('Gagal membaca indeks classes Firestore:', err);
    }
  }

  return byCourseBranch;
}

/**
 * Opsi B (SRS-S4-01): Menambahkan 1 atau banyak praktikan ke lab target dan/atau
 * mendistribusikan ke kelas & mata kuliah di koleksi `users`, `classes`, serta `labs`.
 */
export async function insertStudentsToLab(
  labId: string,
  rows: BulkStudentRowInput[],
  updatedBy?: string,
  options?: BulkMemberInsertOptions
): Promise<{
  addedCount: number;
  createdUsersCount: number;
  updatedClassesCount: number;
  studentIds: string[];
}> {
  const hasRowBranch = rows.some(
    (r) => Boolean(r.courseName?.trim()) && Boolean(r.classCode?.trim())
  );
  const hasFallbackBranch =
    Boolean(options?.fallbackCourseName?.trim()) &&
    Boolean(options?.fallbackClassCode?.trim());
  if (
    !labId &&
    !hasRowBranch &&
    !hasFallbackBranch &&
    (!options?.autoDistributeTargets || options.autoDistributeTargets.length === 0)
  ) {
    throw new Error('Cabang kelas atau distribusi tujuan wajib dipilih.');
  }

  const [{ byEmail, byIdentifier }, classIndex] = await Promise.all([
    loadExistingUsersIndex(),
    loadExistingClassesIndex(),
  ]);

  const nowIso = new Date().toISOString();
  const userAgg = new Map<
    string,
    {
      uid: string;
      name: string;
      email: string;
      identifier: string;
      semester?: number;
      enrolledClasses: Set<string>;
      enrolledCourseKeys: Set<string>;
      isNew: boolean;
    }
  >();
  const classAgg = new Map<
    string,
    {
      id: string;
      courseName: string;
      classCode: string;
      room: string;
      studentJoinCode: string;
      assistantInviteCode: string;
      studentIds: Set<string>;
      isNewDoc: boolean;
    }
  >();
  const labAgg = new Map<string, Set<string>>();

  const distTargets = options?.autoDistributeTargets ?? [];
  let createdUsersCount = 0;

  rows.forEach((row, index) => {
    const cleanName = row.studentName.trim();
    const cleanNim = row.studentNim.trim();
    const normalizedEmail = row.email.trim().toLowerCase();
    if (!cleanName || !cleanNim || !normalizedEmail) return;

    const slug = cleanNim.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let uid =
      byEmail.get(normalizedEmail) || byIdentifier.get(cleanNim.toUpperCase());
    let isNew = false;
    if (!uid) {
      uid = isFirebaseConfigured
        ? `aslab-stu-${slug || `${Date.now()}-${index}`}`
        : `local-student-${slug || `${Date.now()}-${index}`}`;
      byEmail.set(normalizedEmail, uid);
      byIdentifier.set(cleanNim.toUpperCase(), uid);
      isNew = true;
      createdUsersCount++;
    }

    const fallbackDist =
      distTargets.length > 0 ? distTargets[index % distTargets.length] : undefined;
    const rawCourse =
      options?.forceAutoDistribute && fallbackDist
        ? fallbackDist.courseName
        : row.courseName?.trim() ||
          fallbackDist?.courseName ||
          options?.fallbackCourseName?.trim() ||
          '';
    const normCourse = rawCourse ? normalizeCourseName(rawCourse) : '';
    const branchCode = (
      options?.forceAutoDistribute && fallbackDist
        ? fallbackDist.classCode
        : row.classCode?.trim() ||
          fallbackDist?.classCode ||
          options?.fallbackClassCode?.trim() ||
          ''
    ).toUpperCase();

    const parsedSemester = Number(row.semester);
    const resolvedSemester =
      options?.forceAutoDistribute && fallbackDist
        ? fallbackDist.semester
        : Number.isInteger(parsedSemester) &&
            parsedSemester >= 1 &&
            parsedSemester <= 6
          ? parsedSemester
          : fallbackDist?.semester ||
            (normCourse ? getCourseSemester(normCourse) || undefined : undefined) ||
            options?.defaultSemester;

    const hasExplicitLabRef = Boolean(labId || row.labRoom?.trim() || fallbackDist?.labId);
    const targetLab = resolveLabForRow(
      fallbackDist?.labId || labId,
      row.labRoom || fallbackDist?.labRoom,
      normCourse
    );
    const effectiveLabId = hasExplicitLabRef
      ? targetLab?.id || fallbackDist?.labId || labId
      : '';

    const existingUser = userAgg.get(uid) || {
      uid,
      name: cleanName,
      email: normalizedEmail,
      identifier: cleanNim,
      semester: resolvedSemester,
      enrolledClasses: new Set<string>(),
      enrolledCourseKeys: new Set<string>(),
      isNew,
    };
    if (resolvedSemester && !existingUser.semester) {
      existingUser.semester = resolvedSemester;
    }
    if (branchCode) {
      existingUser.enrolledClasses.add(branchCode);
      if (normCourse) {
        existingUser.enrolledCourseKeys.add(`${normCourse} (${branchCode})`);
      }
    }
    userAgg.set(uid, existingUser);

    if (effectiveLabId) {
      const labSet = labAgg.get(effectiveLabId) || new Set<string>();
      labSet.add(uid);
      labAgg.set(effectiveLabId, labSet);
    }

    if (normCourse && branchCode) {
      const lookupKey = `${normCourse.toLowerCase()}::${branchCode}`;
      const existingClass = classIndex.get(lookupKey);
      const prefix = generateCoursePrefix(normCourse).toLowerCase();
      const classId =
        existingClass?.id ||
        `class-${prefix}-${branchCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const existingEntry = classAgg.get(classId);
      if (existingEntry) {
        existingEntry.studentIds.add(uid);
      } else {
        const defaults = buildDeterministicClassCodes(classId, normCourse, branchCode);
        classAgg.set(classId, {
          id: classId,
          courseName: normCourse,
          classCode: branchCode,
          room:
            row.labRoom?.trim() ||
            existingClass?.data.room ||
            targetLab?.name ||
            'Lab Praktikum',
          studentJoinCode:
            existingClass?.data.studentJoinCode || defaults.studentJoinCode,
          assistantInviteCode:
            existingClass?.data.assistantInviteCode || defaults.assistantInviteCode,
          studentIds: new Set([uid]),
          isNewDoc: !existingClass,
        });
      }
    }
  });

  const resolvedIds = Array.from(userAgg.keys());
  if (resolvedIds.length === 0) {
    return {
      addedCount: 0,
      createdUsersCount: 0,
      updatedClassesCount: 0,
      studentIds: [],
    };
  }

  if (isFirebaseConfigured) {
    const ops: { ref: ReturnType<typeof doc>; data: Record<string, any> }[] = [];

    userAgg.forEach((u) => {
      const userData: Record<string, any> = {
        email: u.email,
        name: u.name,
        role: 'STUDENT',
        identifier: u.identifier,
        approvalStatus: 'APPROVED',
        updatedAt: nowIso,
      };
      if (u.semester) userData.semester = u.semester;
      if (u.isNew) userData.createdAt = nowIso;
      if (u.enrolledClasses.size > 0) {
        userData.enrolledClasses = arrayUnion(...Array.from(u.enrolledClasses));
      }
      if (u.enrolledCourseKeys.size > 0) {
        userData.enrolledCourseKeys = arrayUnion(
          ...Array.from(u.enrolledCourseKeys)
        );
      }
      ops.push({ ref: doc(db, 'users', u.uid), data: userData });
    });

    classAgg.forEach((c) => {
      const classData: Record<string, any> = {
        id: c.id,
        courseName: c.courseName,
        classCode: c.classCode,
        room: c.room,
        studentJoinCode: c.studentJoinCode,
        assistantInviteCode: c.assistantInviteCode,
        isOpen: true,
        studentIds: arrayUnion(...Array.from(c.studentIds)),
      };
      if (c.isNewDoc) {
        classData.assistantId = '';
        classData.assistantName = 'Belum Ditugaskan';
        classData.assistantIds = [];
        classData.assistantNames = [];
        classData.createdAt = nowIso;
      }
      ops.push({ ref: doc(db, 'classes', c.id), data: classData });
    });

    labAgg.forEach((uids, targetLabId) => {
      ops.push({
        ref: doc(db, 'labs', targetLabId),
        data: {
          assignedStudentIds: arrayUnion(...Array.from(uids)),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        },
      });
    });

    await commitBatchOperations(ops);
  }

  localLabsStore = localLabsStore.map((lab) => {
    const newUids = labAgg.get(lab.id);
    if (!newUids) return lab;
    const mergedIds = Array.from(
      new Set([...(lab.assignedStudentIds ?? []), ...Array.from(newUids)])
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
    updatedClassesCount: classAgg.size,
    studentIds: resolvedIds,
  };
}

/**
 * Opsi C (SRS-S4-01): Menambahkan 1 atau banyak asprak ke lab target dan/atau
 * mendistribusikan penanggung jawab kelas/mata kuliah.
 */
export async function insertAssistantsToLab(
  labId: string,
  rows: BulkAssistantRowInput[],
  updatedBy?: string,
  options?: BulkMemberInsertOptions
): Promise<{
  addedCount: number;
  createdUsersCount: number;
  updatedClassesCount: number;
  assistantIds: string[];
}> {
  const hasRowBranch = rows.some(
    (r) => Boolean(r.courseName?.trim()) && Boolean(r.classCode?.trim())
  );
  const hasFallbackBranch =
    Boolean(options?.fallbackCourseName?.trim()) &&
    Boolean(options?.fallbackClassCode?.trim());
  if (
    !labId &&
    !hasRowBranch &&
    !hasFallbackBranch &&
    (!options?.autoDistributeTargets || options.autoDistributeTargets.length === 0)
  ) {
    throw new Error('Cabang kelas atau distribusi tujuan wajib dipilih.');
  }

  const [{ byEmail, byIdentifier }, classIndex] = await Promise.all([
    loadExistingUsersIndex(),
    loadExistingClassesIndex(),
  ]);

  const nowIso = new Date().toISOString();
  const userAgg = new Map<
    string,
    {
      uid: string;
      name: string;
      email: string;
      identifier: string;
      semester?: number;
      enrolledClasses: Set<string>;
      isNew: boolean;
    }
  >();
  const classAgg = new Map<
    string,
    {
      id: string;
      courseName: string;
      classCode: string;
      room: string;
      studentJoinCode: string;
      assistantInviteCode: string;
      assistantIds: string[];
      assistantNames: string[];
      isNewDoc: boolean;
    }
  >();
  const labAgg = new Map<string, Set<string>>();

  const distTargets = options?.autoDistributeTargets ?? [];
  let createdUsersCount = 0;

  rows.forEach((row, index) => {
    const cleanName = row.assistantName.trim();
    const cleanCode = row.assistantCode.trim().toUpperCase();
    const normalizedEmail = row.email.trim().toLowerCase();
    if (!cleanName || !cleanCode || !normalizedEmail) return;

    const slug = cleanCode.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let uid =
      byEmail.get(normalizedEmail) || byIdentifier.get(cleanCode);
    let isNew = false;
    if (!uid) {
      uid = isFirebaseConfigured
        ? `aslab-ast-${slug || `${Date.now()}-${index}`}`
        : `local-assistant-${slug || `${Date.now()}-${index}`}`;
      byEmail.set(normalizedEmail, uid);
      byIdentifier.set(cleanCode, uid);
      isNew = true;
      createdUsersCount++;
    }

    const fallbackDist =
      distTargets.length > 0 ? distTargets[index % distTargets.length] : undefined;
    const rawCourse =
      options?.forceAutoDistribute && fallbackDist
        ? fallbackDist.courseName
        : row.courseName?.trim() ||
          fallbackDist?.courseName ||
          options?.fallbackCourseName?.trim() ||
          '';
    const normCourse = rawCourse ? normalizeCourseName(rawCourse) : '';
    const branchCode = (
      options?.forceAutoDistribute && fallbackDist
        ? fallbackDist.classCode
        : row.classCode?.trim() ||
          fallbackDist?.classCode ||
          options?.fallbackClassCode?.trim() ||
          ''
    ).toUpperCase();

    const parsedSemester = Number(row.semester);
    const resolvedSemester =
      options?.forceAutoDistribute && fallbackDist
        ? fallbackDist.semester
        : Number.isInteger(parsedSemester) &&
            parsedSemester >= 1 &&
            parsedSemester <= 6
          ? parsedSemester
          : fallbackDist?.semester ||
            (normCourse ? getCourseSemester(normCourse) || undefined : undefined) ||
            options?.defaultSemester;

    const hasExplicitLabRef = Boolean(labId || row.labRoom?.trim() || fallbackDist?.labId);
    const targetLab = resolveLabForRow(
      fallbackDist?.labId || labId,
      row.labRoom || fallbackDist?.labRoom,
      normCourse
    );
    const effectiveLabId = hasExplicitLabRef
      ? targetLab?.id || fallbackDist?.labId || labId
      : '';

    const existingUser = userAgg.get(uid) || {
      uid,
      name: cleanName,
      email: normalizedEmail,
      identifier: cleanCode,
      semester: resolvedSemester,
      enrolledClasses: new Set<string>(),
      isNew,
    };
    if (branchCode) existingUser.enrolledClasses.add(branchCode);
    userAgg.set(uid, existingUser);

    if (effectiveLabId) {
      const labSet = labAgg.get(effectiveLabId) || new Set<string>();
      labSet.add(uid);
      labAgg.set(effectiveLabId, labSet);
    }

    if (normCourse && branchCode) {
      const lookupKey = `${normCourse.toLowerCase()}::${branchCode}`;
      const existingClass = classIndex.get(lookupKey);
      const prefix = generateCoursePrefix(normCourse).toLowerCase();
      const classId =
        existingClass?.id ||
        `class-${prefix}-${branchCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const existingEntry = classAgg.get(classId);
      if (existingEntry) {
        if (!existingEntry.assistantIds.includes(uid)) {
          existingEntry.assistantIds.push(uid);
          existingEntry.assistantNames.push(cleanName);
        }
      } else {
        const defaults = buildDeterministicClassCodes(classId, normCourse, branchCode);
        classAgg.set(classId, {
          id: classId,
          courseName: normCourse,
          classCode: branchCode,
          room:
            row.labRoom?.trim() ||
            existingClass?.data.room ||
            targetLab?.name ||
            'Lab Praktikum',
          studentJoinCode:
            existingClass?.data.studentJoinCode || defaults.studentJoinCode,
          assistantInviteCode:
            existingClass?.data.assistantInviteCode || defaults.assistantInviteCode,
          assistantIds: [uid],
          assistantNames: [cleanName],
          isNewDoc: !existingClass,
        });
      }
    }
  });

  const resolvedIds = Array.from(userAgg.keys());
  if (resolvedIds.length === 0) {
    return {
      addedCount: 0,
      createdUsersCount: 0,
      updatedClassesCount: 0,
      assistantIds: [],
    };
  }

  if (isFirebaseConfigured) {
    const ops: { ref: ReturnType<typeof doc>; data: Record<string, any> }[] = [];

    userAgg.forEach((u) => {
      const userData: Record<string, any> = {
        email: u.email,
        name: u.name,
        role: 'ASSISTANT',
        identifier: u.identifier,
        approvalStatus: 'APPROVED',
        updatedAt: nowIso,
      };
      if (u.semester) userData.semester = u.semester;
      if (u.isNew) userData.createdAt = nowIso;
      if (u.enrolledClasses.size > 0) {
        userData.enrolledClasses = arrayUnion(...Array.from(u.enrolledClasses));
      }
      ops.push({ ref: doc(db, 'users', u.uid), data: userData });
    });

    classAgg.forEach((c) => {
      const classData: Record<string, any> = {
        id: c.id,
        courseName: c.courseName,
        classCode: c.classCode,
        room: c.room,
        studentJoinCode: c.studentJoinCode,
        assistantInviteCode: c.assistantInviteCode,
        isOpen: true,
        assistantId: c.assistantIds[0] || '',
        assistantName: c.assistantNames.join(', '),
        assistantIds: arrayUnion(...c.assistantIds),
        assistantNames: arrayUnion(...c.assistantNames),
      };
      if (c.isNewDoc) {
        classData.studentIds = [];
        classData.createdAt = nowIso;
      }
      ops.push({ ref: doc(db, 'classes', c.id), data: classData });
    });

    labAgg.forEach((uids, targetLabId) => {
      ops.push({
        ref: doc(db, 'labs', targetLabId),
        data: {
          assignedAssistantIds: arrayUnion(...Array.from(uids)),
          updatedBy: updatedBy || 'Asisten Laboratorium',
          updatedAt: nowIso,
        },
      });
    });

    await commitBatchOperations(ops);
  }

  localLabsStore = localLabsStore.map((lab) => {
    const newUids = labAgg.get(lab.id);
    if (!newUids) return lab;
    const mergedIds = Array.from(
      new Set([...(lab.assignedAssistantIds ?? []), ...Array.from(newUids)])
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
    updatedClassesCount: classAgg.size,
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
}> {
  const byEmail = new Map<string, string>();
  const byIdentifier = new Map<string, string>();

  if (isFirebaseConfigured) {
    try {
      const snap = await getDocs(collection(db, 'users'));
      snap.docs.forEach((d) => {
        const data = d.data() as Record<string, any>;
        const email = String(data.email || '').trim().toLowerCase();
        const identifier = String(data.identifier || '').trim().toUpperCase();
        if (email) byEmail.set(email, d.id);
        if (identifier) byIdentifier.set(identifier, d.id);
      });
    } catch (err) {
      console.warn('Gagal membaca indeks users Firestore:', err);
    }
  }

  return { byEmail, byIdentifier };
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
        room: cls.room,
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

/**
 * Menambahkan 1 atau banyak praktikan ke satu kelas target (`classes`).
 */
export async function insertStudentsToClass(
  targetClass: PracticalClass,
  rows: BulkStudentRowInput[],
  updatedBy?: string
): Promise<{ addedCount: number; createdUsersCount: number; studentIds: string[] }> {
  if (!targetClass?.id) throw new Error('Kelas tujuan wajib dipilih.');
  const res = await insertStudentsToClasses([targetClass], rows, updatedBy);
  return {
    addedCount: res.addedCount,
    createdUsersCount: res.createdUsersCount,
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
): Promise<{ addedCount: number; createdUsersCount: number; assistantIds: string[] }> {
  if (!targetClass?.id) throw new Error('Kelas tujuan wajib dipilih.');
  const res = await insertAssistantsToClasses([targetClass], rows, updatedBy);
  return {
    addedCount: res.addedCount,
    createdUsersCount: res.createdUsersCount,
    assistantIds: res.assistantIds,
  };
}

/**
 * Opsi D: Menambahkan 1 atau banyak Aslab (ASLAB) beserta lab tanggung jawab & cakupan periode.
 */
export async function insertAslabsBatch(
  fallbackLabId: string,
  rows: BulkAslabRowInput[],
  updatedBy?: string
): Promise<{
  addedCount: number;
  createdUsersCount: number;
  aslabIds: string[];
}> {
  const { byEmail, byIdentifier } = await loadExistingUsersIndex();
  const nowIso = new Date().toISOString();
  const ops: { ref: ReturnType<typeof doc>; data: Record<string, any> }[] = [];
  const aslabIds: string[] = [];
  let createdUsersCount = 0;

  rows.forEach((row, index) => {
    const cleanName = row.aslabName.trim();
    const cleanCode = row.aslabCode.trim().toUpperCase();
    const normalizedEmail = row.email.trim().toLowerCase();
    if (!cleanName || !cleanCode || !normalizedEmail) return;

    const slug = cleanCode.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let uid = byEmail.get(normalizedEmail) || byIdentifier.get(cleanCode);
    const isNew = !uid;
    if (!uid) {
      uid = isFirebaseConfigured
        ? `aslab-asl-${slug || `${Date.now()}-${index}`}`
        : `local-aslab-${slug || `${Date.now()}-${index}`}`;
      byEmail.set(normalizedEmail, uid);
      byIdentifier.set(cleanCode, uid);
      createdUsersCount++;
    }

    const targetLab = resolveLabForRow(fallbackLabId, row.managedLab);
    const userData: Record<string, any> = {
      email: normalizedEmail,
      name: cleanName,
      role: 'ASLAB',
      identifier: cleanCode,
      approvalStatus: 'APPROVED',
      updatedAt: nowIso,
    };
    if (row.periodScope?.trim()) {
      userData.periodScope = row.periodScope.trim().toUpperCase();
    }
    if (targetLab) {
      userData.managedLabIds = arrayUnion(targetLab.id);
      userData.managedLabs = arrayUnion(targetLab.name);
    }
    if (isNew) {
      userData.createdAt = nowIso;
    }

    ops.push({ ref: doc(db, 'users', uid), data: userData });
    if (targetLab) {
      ops.push({
        ref: doc(db, 'labs', targetLab.id),
        data: {
          aslabId: uid,
          updatedBy: updatedBy || cleanName,
          updatedAt: nowIso,
        },
      });
    }
    aslabIds.push(uid);
  });

  if (isFirebaseConfigured && ops.length > 0) {
    await commitBatchOperations(ops);
  }

  return {
    addedCount: aslabIds.length,
    createdUsersCount,
    aslabIds,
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
