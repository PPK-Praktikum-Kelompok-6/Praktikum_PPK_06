/**
 * Single source of truth untuk struktur akademik bertingkat:
 * Periode (Ganjil/Genap) -> Semester (1..6) -> Mata Kuliah -> Kelas (A..E) -> Cabang Kelas (A1..E2).
 */

export type AcademicPeriod = 'GANJIL' | 'GENAP';
export type PeriodControlMode = 'AUTO' | 'MANUAL';
export type AcademicSemesterNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type ClassGroupLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export interface SemesterCurriculumSpec {
  semester: AcademicSemesterNumber;
  period: AcademicPeriod;
  label: string;
  courses: readonly string[];
  classLetters: readonly ClassGroupLetter[];
}

export const PERIOD_INFO: Record<
  AcademicPeriod,
  {
    period: AcademicPeriod;
    title: string;
    shortTitle: string;
    monthsLabel: string;
    semesters: readonly AcademicSemesterNumber[];
    description: string;
  }
> = {
  GANJIL: {
    period: 'GANJIL',
    title: 'Semester Ganjil',
    shortTitle: 'Ganjil',
    monthsLabel: 'Agustus – Desember',
    semesters: [1, 3, 5],
    description: 'Interface Periode Ganjil (Agustus – Desember) • Semester 1, 3, 5',
  },
  GENAP: {
    period: 'GENAP',
    title: 'Semester Genap',
    shortTitle: 'Genap',
    monthsLabel: 'Februari – Juni',
    semesters: [2, 4, 6],
    description: 'Interface Periode Genap (Februari – Juni) • Semester 2, 4, 6',
  },
};

export const SEMESTER_CURRICULUM: Record<
  AcademicSemesterNumber,
  SemesterCurriculumSpec
> = {
  1: {
    semester: 1,
    period: 'GANJIL',
    label: 'Semester 1',
    courses: ['Dasar Pemrograman', 'Dasar Sistem'],
    classLetters: ['A', 'B', 'C', 'D'],
  },
  2: {
    semester: 2,
    period: 'GENAP',
    label: 'Semester 2',
    courses: ['Algoritma Pemrograman'],
    classLetters: ['A', 'B', 'C', 'D'],
  },
  3: {
    semester: 3,
    period: 'GANJIL',
    label: 'Semester 3',
    courses: ['Sistem Operasi', 'Struktur Data', 'Basis Data'],
    classLetters: ['A', 'B', 'C', 'D', 'E'],
  },
  4: {
    semester: 4,
    period: 'GENAP',
    label: 'Semester 4',
    courses: [
      'Manajemen Basis Data',
      'Pemrograman Berorientasi Objek',
      'Grafik dan Teknik Interaktif',
      'Analisis dan Strategi Algoritma',
      'Jaringan Komputer',
    ],
    classLetters: ['A', 'B', 'C', 'D', 'E'],
  },
  5: {
    semester: 5,
    period: 'GANJIL',
    label: 'Semester 5',
    courses: ['Pembelajaran Mesin', 'Pengembangan Platform Khusus'],
    classLetters: ['A', 'B', 'C', 'D'],
  },
  6: {
    semester: 6,
    period: 'GENAP',
    label: 'Semester 6',
    courses: ['Pengembangan Perangkat Lunak', 'Pemrograman Intermediate'],
    classLetters: ['A', 'B', 'C', 'D'],
  },
};

export const OFFICIAL_COURSES = [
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

export type OfficialCourseName = (typeof OFFICIAL_COURSES)[number];

export const LEGACY_COURSE_MAP: Record<string, OfficialCourseName> = {
  'basis data lanjut': 'Manajemen Basis Data',
  'struktur data & algoritma': 'Struktur Data',
  'struktur data dan algoritma': 'Struktur Data',
  'pemrograman perangkat keras': 'Pengembangan Platform Khusus',
  ppk: 'Pengembangan Platform Khusus',
  'pemrograman web & mobile': 'Pengembangan Platform Khusus',
  'pemrograman web dan mobile': 'Pengembangan Platform Khusus',
  'pemrograman berbasis objek': 'Pemrograman Berorientasi Objek',
  pbo: 'Pemrograman Berorientasi Objek',
  'kecerdasan buatan': 'Pembelajaran Mesin',
  'praktikum jaringan komputer': 'Jaringan Komputer',
  ppl: 'Pengembangan Perangkat Lunak',
};

/**
 * Mendeteksi periode semester otomatis berdasarkan bulan kalender:
 * Agustus - Desember => GANJIL (termasuk Januari transisi akhir ganjil)
 * Februari - Juni => GENAP (termasuk Juli transisi akhir genap)
 */
export function detectAcademicPeriodFromDate(date: Date = new Date()): AcademicPeriod {
  const month = date.getMonth() + 1; // 1..12
  if (month >= 8 && month <= 12) return 'GANJIL';
  if (month >= 2 && month <= 6) return 'GENAP';
  return month === 1 ? 'GANJIL' : 'GENAP';
}

export function getSemestersForPeriod(
  period: AcademicPeriod
): AcademicSemesterNumber[] {
  return [...PERIOD_INFO[period].semesters];
}

export function getCoursesForSemester(
  semester: AcademicSemesterNumber
): string[] {
  return [...SEMESTER_CURRICULUM[semester].courses];
}

export function getCoursesForPeriod(period: AcademicPeriod): string[] {
  return getSemestersForPeriod(period).flatMap((smt) =>
    getCoursesForSemester(smt)
  );
}

export function getClassLettersForSemester(
  semester: AcademicSemesterNumber
): ClassGroupLetter[] {
  return [...SEMESTER_CURRICULUM[semester].classLetters];
}

export function getBranchesForClassLetter(letter: ClassGroupLetter): string[] {
  return [`${letter}1`, `${letter}2`];
}

export function getAllBranchesForSemester(
  semester: AcademicSemesterNumber
): string[] {
  return getClassLettersForSemester(semester).flatMap((letter) =>
    getBranchesForClassLetter(letter)
  );
}

export function getClassGroupLetter(classCode?: string): ClassGroupLetter | null {
  const clean = (classCode || '').trim().toUpperCase();
  if (!clean) return null;
  const first = clean[0];
  if (first === 'A' || first === 'B' || first === 'C' || first === 'D' || first === 'E') {
    return first;
  }
  return null;
}

/** Mengubah nama mata kuliah lama atau beda kapitalisasi ke nama resmi. */
export function normalizeCourseName(raw?: string): string {
  if (!raw || !raw.trim()) return '';
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  const key = collapsed.toLowerCase();

  if (key in LEGACY_COURSE_MAP) {
    return LEGACY_COURSE_MAP[key];
  }

  const officialMatch = OFFICIAL_COURSES.find((c) => c.toLowerCase() === key);
  return officialMatch ?? collapsed;
}

export function getCourseSemester(
  courseName?: string
): AcademicSemesterNumber | null {
  const normalized = normalizeCourseName(courseName).toLowerCase();
  if (!normalized) return null;

  for (const smt of [1, 2, 3, 4, 5, 6] as AcademicSemesterNumber[]) {
    const found = SEMESTER_CURRICULUM[smt].courses.some(
      (c) => c.toLowerCase() === normalized
    );
    if (found) return smt;
  }
  return null;
}

export function getCoursePeriod(courseName?: string): AcademicPeriod | null {
  const smt = getCourseSemester(courseName);
  if (!smt) return null;
  return SEMESTER_CURRICULUM[smt].period;
}

export function doesCourseBelongToPeriod(
  courseName: string | undefined,
  period: AcademicPeriod
): boolean {
  const coursePeriod = getCoursePeriod(courseName);
  if (!coursePeriod) return true;
  return coursePeriod === period;
}

/** Mengecek apakah nama mata kuliah termasuk salah satu mata kuliah resmi. */
export function isOfficialCourse(name?: string): boolean {
  if (!name) return false;
  return OFFICIAL_COURSES.includes(name as OfficialCourseName);
}

const STOPWORDS = new Set([
  'DAN',
  'ATAU',
  'DENGAN',
  'UNTUK',
  'PADA',
  'DI',
  'KE',
  'DARI',
  'OF',
  'AND',
]);

/**
 * Menghasilkan singkatan nama mata kuliah (contoh: "Pengembangan Platform Khusus" -> "PPK",
 * "Basis Data" -> "BD", "Struktur Data" -> "SD", "Jaringan Komputer" -> "JK").
 */
export function generateCoursePrefix(courseName: string): string {
  const words = courseName
    .trim()
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.toUpperCase())
    .filter((w) => w.length > 0 && !STOPWORDS.has(w));

  if (words.length >= 2) {
    return words
      .slice(0, 4)
      .map((w) => w[0])
      .join('');
  }
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }
  return 'PPK';
}
