import { normalizeCourseName } from '@/constants/courses';
import {
  EffectiveSessionStatus,
  getEffectiveSessionStatus,
  getSessionDateParts,
} from '@/store/rules';
import { PracticalClass, PracticalSession } from '@/types/attendance';
import { LabLocation } from '@/types/lab';
import { isRoomMatchingLab } from '@/utils/geo';

export interface CalendarCell {
  dateKey: string;
  day: number;
  month: number;
  year: number;
  isCurrentMonth: boolean;
}

const FULL_MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatMonthYearIndonesian(year: number, monthIndex: number): string {
  const safeMonth = ((monthIndex % 12) + 12) % 12;
  return `${FULL_MONTH_NAMES[safeMonth]} ${year}`;
}

export function toDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function getTodayDateKey(now: Date = new Date()): string {
  return toDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getSessionDateKey(dateStr?: string): string | null {
  const parts = getSessionDateParts(dateStr);
  if (!parts) return null;
  return toDateKey(parts.year, parts.month, parts.day);
}

/**
 * Membangun grid kalender bulanan 42 sel (6 baris x 7 hari, Senin–Minggu).
 */
export function buildCalendarMonthCells(
  year: number,
  monthIndex: number
): CalendarCell[] {
  const firstDayOfMonth = new Date(year, monthIndex, 1);
  // Konversi JS Sunday=0..Saturday=6 menjadi Monday=0..Sunday=6
  const startWeekday = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const prevMonthDate = new Date(year, monthIndex, 0);
  const daysInPrevMonth = prevMonthDate.getDate();
  const prevYear = prevMonthDate.getFullYear();
  const prevMonth = prevMonthDate.getMonth();

  const nextMonthDate = new Date(year, monthIndex + 1, 1);
  const nextYear = nextMonthDate.getFullYear();
  const nextMonth = nextMonthDate.getMonth();

  const cells: CalendarCell[] = [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    cells.push({
      dateKey: toDateKey(prevYear, prevMonth, day),
      day,
      month: prevMonth,
      year: prevYear,
      isCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      dateKey: toDateKey(year, monthIndex, day),
      day,
      month: monthIndex,
      year,
      isCurrentMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    cells.push({
      dateKey: toDateKey(nextYear, nextMonth, nextDay),
      day: nextDay,
      month: nextMonth,
      year: nextYear,
      isCurrentMonth: false,
    });
    nextDay++;
  }

  return cells;
}

const STATUS_PRIORITY: Record<EffectiveSessionStatus, number> = {
  OPEN: 0,
  NOT_STARTED: 1,
  MISSED: 2,
  CLOSED: 3,
};

/**
 * Mengelompokkan sesi praktikum berdasarkan kunci tanggal (`YYYY-MM-DD`).
 */
export function groupSessionsByDate(
  sessions: PracticalSession[]
): Record<string, PracticalSession[]> {
  const map: Record<string, PracticalSession[]> = {};
  for (const session of sessions) {
    const key = getSessionDateKey(session.date);
    if (!key) continue;
    if (!map[key]) {
      map[key] = [];
    }
    map[key].push(session);
  }

  Object.keys(map).forEach((key) => {
    map[key].sort((a, b) => {
      const pDiff =
        STATUS_PRIORITY[getEffectiveSessionStatus(a)] -
        STATUS_PRIORITY[getEffectiveSessionStatus(b)];
      if (pDiff !== 0) return pDiff;
      return (a.timeSlot || '').localeCompare(b.timeSlot || '');
    });
  });

  return map;
}

/**
 * Filter sesi berdasarkan mata kuliah/praktikum, kode kelas, status sesi, dan kata kunci pencarian.
 */
export function filterSessionsForAslab(
  sessions: PracticalSession[],
  courseFilter: string,
  classFilter: string,
  statusFilter: 'ALL' | EffectiveSessionStatus = 'ALL',
  searchQuery: string = ''
): PracticalSession[] {
  const normCourse =
    courseFilter && courseFilter !== 'ALL'
      ? normalizeCourseName(courseFilter).toLowerCase()
      : '';
  const normClass =
    classFilter && classFilter !== 'ALL' ? classFilter.trim().toUpperCase() : '';
  const q = searchQuery.trim().toLowerCase();

  return sessions.filter((s) => {
    if (normCourse) {
      const sCourse = normalizeCourseName(s.courseName || '').toLowerCase();
      if (sCourse !== normCourse) return false;
    }
    if (normClass) {
      if ((s.classCode || '').trim().toUpperCase() !== normClass) return false;
    }
    if (
      statusFilter !== 'ALL' &&
      getEffectiveSessionStatus(s) !== statusFilter
    ) {
      return false;
    }
    if (q) {
      const haystack = `${s.courseName || ''} ${s.classCode || ''} ${s.room || ''} ${s.assistantName || ''} ${s.date || ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Filter daftar kelas berdasarkan mata kuliah, kode kelas, dan kata kunci pencarian.
 */
export function filterClassesForAslab(
  classes: PracticalClass[],
  courseFilter: string,
  classFilter: string,
  searchQuery: string = ''
): PracticalClass[] {
  const normCourse =
    courseFilter && courseFilter !== 'ALL'
      ? normalizeCourseName(courseFilter).toLowerCase()
      : '';
  const normClass =
    classFilter && classFilter !== 'ALL' ? classFilter.trim().toUpperCase() : '';
  const q = searchQuery.trim().toLowerCase();

  return classes.filter((c) => {
    if (normCourse) {
      const cCourse = normalizeCourseName(c.courseName || '').toLowerCase();
      if (cCourse !== normCourse) return false;
    }
    if (normClass) {
      if ((c.classCode || '').trim().toUpperCase() !== normClass) return false;
    }
    if (q) {
      const assistantText = (c.assistantNames || []).join(' ') || c.assistantName || '';
      const haystack = `${c.courseName || ''} ${c.classCode || ''} ${c.room || ''} ${assistantText}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Filter laboratorium berdasarkan mata kuliah, kelas terkait, dan kata kunci pencarian.
 */
export function filterLabsForAslab(
  labs: LabLocation[],
  sessions: PracticalSession[],
  classes: PracticalClass[],
  courseFilter: string,
  classFilter: string,
  searchQuery: string = ''
): LabLocation[] {
  const hasCourse = Boolean(courseFilter && courseFilter !== 'ALL');
  const hasClass = Boolean(classFilter && classFilter !== 'ALL');
  const q = searchQuery.trim().toLowerCase();
  if (!hasCourse && !hasClass && !q) return labs;

  const normCourse = hasCourse
    ? normalizeCourseName(courseFilter).toLowerCase()
    : '';
  const normClass = hasClass ? classFilter.trim().toUpperCase() : '';

  return labs.filter((lab) => {
    const labMatchesQuery =
      !q ||
      `${lab.name || ''} ${lab.building || ''} ${lab.courseName || ''}`
        .toLowerCase()
        .includes(q);

    const matchesSession = sessions.some((s) => {
      if (!isRoomMatchingLab(s.room, lab)) return false;
      if (
        normCourse &&
        normalizeCourseName(s.courseName || '').toLowerCase() !== normCourse
      ) {
        return false;
      }
      if (normClass && (s.classCode || '').trim().toUpperCase() !== normClass) {
        return false;
      }
      if (q && !labMatchesQuery) {
        const sHaystack = `${s.courseName || ''} ${s.classCode || ''} ${s.room || ''} ${s.assistantName || ''}`.toLowerCase();
        if (!sHaystack.includes(q)) return false;
      }
      return true;
    });

    if (matchesSession) return true;

    const matchesClass = classes.some((c) => {
      if (!c.room || !isRoomMatchingLab(c.room, lab)) return false;
      if (
        normCourse &&
        normalizeCourseName(c.courseName || '').toLowerCase() !== normCourse
      ) {
        return false;
      }
      if (normClass && (c.classCode || '').trim().toUpperCase() !== normClass) {
        return false;
      }
      if (q && !labMatchesQuery) {
        const assistantText = (c.assistantNames || []).join(' ') || c.assistantName || '';
        const cHaystack = `${c.courseName || ''} ${c.classCode || ''} ${c.room || ''} ${assistantText}`.toLowerCase();
        if (!cHaystack.includes(q)) return false;
      }
      return true;
    });

    if (matchesClass) return true;

    if (!hasClass) {
      const courseOk =
        !hasCourse ||
        (Boolean(lab.courseName) &&
          normalizeCourseName(lab.courseName || '').toLowerCase() === normCourse);
      if (courseOk && q && labMatchesQuery) {
        return true;
      }
      if (hasCourse && !q && lab.courseName) {
        return normalizeCourseName(lab.courseName).toLowerCase() === normCourse;
      }
    }

    return false;
  });
}
