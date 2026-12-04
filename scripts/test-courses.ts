import {
  generateCoursePrefix,
  getBranchesForClassLetter,
  getClassLettersForSemester,
  getCoursesForSemester,
  getSemestersForPeriod,
  isOfficialCourse,
  OFFICIAL_COURSES,
  normalizeCourseName,
} from '../src/constants/courses';
import { DEFAULT_CLASSES, MOCK_SESSIONS } from '../src/data/mockData';

function fail(message: string): never {
  throw new Error(message);
}

function assert(condition: boolean, message: string): void {
  if (!condition) fail(message);
}

console.log('=== RUNNING TESTS FOR OFFICIAL COURSES & SEED CATALOG ===\n');

const EXPECTED_COURSES = [
  'Dasar Pemrograman',
  'Dasar Sistem',
  'Algoritma Pemrograman',
  'Sistem Operasi',
  'Struktur Data',
  'Basis Data',
  'Manajemen Basis Data',
  'Pemrograman Berorientasi Objek',
  'Grafik dan Teknik Interaktif',
  'Analisis dan Strategi Algoritma',
  'Jaringan Komputer',
  'Pembelajaran Mesin',
  'Pengembangan Platform Khusus',
  'Pengembangan Perangkat Lunak',
  'Pemrograman Intermediate',
] as const;

// 1. Official catalog & curriculum structure check
assert(
  OFFICIAL_COURSES.length === 15,
  `Expected 15 official courses, got ${OFFICIAL_COURSES.length}`
);
EXPECTED_COURSES.forEach((expected, idx) => {
  assert(
    OFFICIAL_COURSES[idx] === expected,
    `Course mismatch at index ${idx}: expected "${expected}", got "${OFFICIAL_COURSES[idx]}"`
  );
});
assert(
  getSemestersForPeriod('GANJIL').join(',') === '1,3,5',
  'GANJIL semesters should be 1,3,5'
);
assert(
  getSemestersForPeriod('GENAP').join(',') === '2,4,6',
  'GENAP semesters should be 2,4,6'
);
assert(
  getCoursesForSemester(3).join(',') === 'Sistem Operasi,Struktur Data,Basis Data',
  'Semester 3 courses mismatch'
);
assert(
  getClassLettersForSemester(3).join(',') === 'A,B,C,D,E' &&
    getClassLettersForSemester(5).join(',') === 'A,B,C,D',
  'Class letters per semester mismatch'
);
assert(
  getBranchesForClassLetter('B').join(',') === 'B1,B2',
  'Branches for class B should be B1,B2'
);
console.log('[TEST 1] OFFICIAL_COURSES & semester hierarchy PASS');

// 2. Legacy normalization check
const legacyInputs = [
  'Basis Data Lanjut',
  'Struktur Data & Algoritma',
  'Pemrograman Perangkat Keras',
  'Pemrograman Web & Mobile',
  'Pemrograman Berbasis Objek',
  'Kecerdasan Buatan',
  'Praktikum Jaringan Komputer',
  'Struktur data',
  '  analisis  dan   strategi algoritma ',
];
for (const raw of legacyInputs) {
  const normalized = normalizeCourseName(raw);
  assert(
    isOfficialCourse(normalized),
    `Expected "${raw}" -> "${normalized}" to be an official course`
  );
}
console.log('[TEST 2] All legacy course strings normalize to official courses -> PASS');

// 3. Default classes retain unique codes/IDs and normalize cleanly
assert(
  DEFAULT_CLASSES.length >= 12,
  `Expected at least 12 DEFAULT_CLASSES, got ${DEFAULT_CLASSES.length}`
);
for (const cls of DEFAULT_CLASSES) {
  const normalized = normalizeCourseName(cls.courseName);
  assert(
    isOfficialCourse(normalized),
    `Expected DEFAULT_CLASSES ${cls.id} (${cls.courseName}) to normalize to an official course`
  );
}
assert(new Set(DEFAULT_CLASSES.map((c) => c.id)).size === DEFAULT_CLASSES.length, 'Duplicate class ids in DEFAULT_CLASSES');
assert(new Set(DEFAULT_CLASSES.map((c) => c.classCode)).size === DEFAULT_CLASSES.length, 'Duplicate classCodes in DEFAULT_CLASSES');
assert(new Set(DEFAULT_CLASSES.map((c) => c.studentJoinCode)).size === DEFAULT_CLASSES.length, 'Duplicate studentJoinCodes in DEFAULT_CLASSES');
assert(new Set(DEFAULT_CLASSES.map((c) => c.assistantInviteCode)).size === DEFAULT_CLASSES.length, 'Duplicate assistantInviteCodes in DEFAULT_CLASSES');

// Demo students stay enrolled only in A1, B2, C1 by default
for (const cls of DEFAULT_CLASSES) {
  if (['A1', 'B2', 'C1'].includes(cls.classCode)) {
    assert(
      (cls.studentIds?.length ?? 0) > 0,
      `Expected ${cls.classCode} to retain demo students`
    );
  } else {
    assert(
      (cls.studentIds?.length ?? 0) === 0,
      `Expected ${cls.classCode} to start with empty studentIds`
    );
  }
}
console.log('[TEST 3] DEFAULT_CLASSES has unique identifiers and normalizes cleanly -> PASS');

// 4. Mock sessions use official courses only
for (const sess of MOCK_SESSIONS) {
  assert(
    isOfficialCourse(sess.courseName),
    `Mock session ${sess.id} has non-official course ${sess.courseName}`
  );
}
console.log('[TEST 4] MOCK_SESSIONS use official courses only -> PASS');

// 5. Unique course prefixes across all 15 courses
const prefixes = new Set(OFFICIAL_COURSES.map((c) => generateCoursePrefix(c)));
assert(prefixes.size === 15, `Expected 15 unique prefixes, got ${prefixes.size}`);
console.log('[TEST 5] generateCoursePrefix produces 15 unique prefixes -> PASS');

console.log('\n=== ALL OFFICIAL COURSE TESTS PASSED ===');
