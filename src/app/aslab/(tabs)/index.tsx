import { Href, router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { FeedbackModal } from '@/components/ui/FeedbackModal';
import { LiveClock } from '@/components/ui/LiveClock';
import { Screen } from '@/components/ui/Screen';
import { normalizeCourseName, OFFICIAL_COURSES } from '@/constants/courses';
import { Colors, Spacing } from '@/constants/theme';
import { LabConfigModal } from '@/features/labs/components/LabConfigModal';
import { LabDashboardStats } from '@/features/labs/components/LabDashboardStats';
import { LabFilterBar } from '@/features/labs/components/LabFilterBar';
import { LabPeriodFilter } from '@/features/labs/components/LabPeriodFilter';
import { LabScheduleCalendar } from '@/features/labs/components/LabScheduleCalendar';
import { subscribeAllClasses } from '@/services/admin';
import { AuthUser, subscribeAllUsers } from '@/services/auth';
import {
  DashboardPeriod,
  getLabs,
  LabFinancialRecord,
  subscribeLabs,
  subscribePaidFinesAndPayments,
} from '@/services/labs';
import {
  checkAndAutoCloseExpiredSessions,
  subscribeAllSessions,
} from '@/services/sessions';
import { useCurrentUser } from '@/store/hooks';
import { EffectiveSessionStatus } from '@/store/rules';
import { PracticalClass, PracticalSession } from '@/types/attendance';
import { LabLocation } from '@/types/lab';
import { formatTime } from '@/utils/formatTime';
import {
  filterClassesForAslab,
  filterLabsForAslab,
  filterSessionsForAslab,
} from '@/utils/labCalendar';

export default function AslabDashboardScreen() {
  const { currentUser } = useCurrentUser();
  const [period, setPeriod] = useState<DashboardPeriod>('month');
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EffectiveSessionStatus>('ALL');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [calendarVisible, setCalendarVisible] = useState(false);

  const [labs, setLabs] = useState<LabLocation[]>([]);
  const [classes, setClasses] = useState<PracticalClass[]>([]);
  const [sessions, setSessions] = useState<PracticalSession[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [paidFines, setPaidFines] = useState<LabFinancialRecord[]>([]);
  const [lastSyncedIso, setLastSyncedIso] = useState<string>(() =>
    new Date().toISOString()
  );
  const [refreshing, setRefreshing] = useState(false);

  const [selectedLab, setSelectedLab] = useState<LabLocation | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    title: string;
    message: string;
  }>({
    visible: false,
    title: '',
    message: '',
  });

  // Sinkronisasi Real-Time otomatis seluruh koleksi database (labs, classes, sessions, users, fines/payments)
  useEffect(() => {
    const markSynced = () => setLastSyncedIso(new Date().toISOString());

    const unsubLabs = subscribeLabs((list) => {
      setLabs(list);
      markSynced();
    });
    const unsubClasses = subscribeAllClasses((list) => {
      setClasses(list);
      markSynced();
    });
    const unsubSessions = subscribeAllSessions((list) => {
      setSessions(list);
      markSynced();
    });
    const unsubUsers = subscribeAllUsers((list) => {
      setUsers(list);
      markSynced();
    });
    const unsubFines = subscribePaidFinesAndPayments((list) => {
      setPaidFines(list);
      markSynced();
    });

    return () => {
      unsubLabs();
      unsubClasses();
      unsubSessions();
      unsubUsers();
      unsubFines();
    };
  }, []);

  // Logic sinkronisasi berkala: tutup otomatis sesi OPEN yang telah melewati waktu selesai
  useEffect(() => {
    const interval = setInterval(() => {
      if (sessions.some((s) => s.status === 'OPEN')) {
        void checkAndAutoCloseExpiredSessions(sessions);
      }
    }, 30_000);
    return () => clearInterval(interval);
  }, [sessions]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const freshLabs = await getLabs();
      setLabs(freshLabs);
      await checkAndAutoCloseExpiredSessions(sessions);
      setLastSyncedIso(new Date().toISOString());
    } finally {
      setRefreshing(false);
    }
  };

  // Opsi filter praktikum (mata kuliah) yang tersedia
  const availableCourses = useMemo(() => {
    const set = new Set<string>(OFFICIAL_COURSES);
    classes.forEach((c) => {
      if (c.courseName) set.add(normalizeCourseName(c.courseName));
    });
    sessions.forEach((s) => {
      if (s.courseName) set.add(normalizeCourseName(s.courseName));
    });
    labs.forEach((l) => {
      if (l.courseName) set.add(normalizeCourseName(l.courseName));
    });
    return Array.from(set);
  }, [classes, sessions, labs]);

  // Opsi filter kelas (otomatis menyesuaikan jika filter mata kuliah dipilih)
  const availableClasses = useMemo(() => {
    const codes = new Set<string>();
    const normCourse =
      courseFilter !== 'ALL'
        ? normalizeCourseName(courseFilter).toLowerCase()
        : '';

    classes.forEach((c) => {
      if (
        normCourse &&
        normalizeCourseName(c.courseName || '').toLowerCase() !== normCourse
      ) {
        return;
      }
      if (c.classCode) codes.add(c.classCode.trim().toUpperCase());
    });

    sessions.forEach((s) => {
      if (
        normCourse &&
        normalizeCourseName(s.courseName || '').toLowerCase() !== normCourse
      ) {
        return;
      }
      if (s.classCode) codes.add(s.classCode.trim().toUpperCase());
    });

    return Array.from(codes).sort();
  }, [classes, sessions, courseFilter]);

  const effectiveClassFilter =
    classFilter !== 'ALL' && availableClasses.includes(classFilter)
      ? classFilter
      : 'ALL';

  const filteredSessions = useMemo(
    () =>
      filterSessionsForAslab(
        sessions,
        courseFilter,
        effectiveClassFilter,
        statusFilter,
        searchQuery
      ),
    [sessions, courseFilter, effectiveClassFilter, statusFilter, searchQuery]
  );

  const filteredClasses = useMemo(
    () =>
      filterClassesForAslab(
        classes,
        courseFilter,
        effectiveClassFilter,
        searchQuery
      ),
    [classes, courseFilter, effectiveClassFilter, searchQuery]
  );

  const filteredLabs = useMemo(
    () =>
      filterLabsForAslab(
        labs,
        sessions,
        classes,
        courseFilter,
        effectiveClassFilter,
        searchQuery
      ),
    [labs, sessions, classes, courseFilter, effectiveClassFilter, searchQuery]
  );

  const filteredPaidFines = useMemo(() => {
    const allowedSessionIds = new Set(filteredSessions.map((s) => s.id));
    const q = searchQuery.trim().toLowerCase();
    if (
      courseFilter === 'ALL' &&
      effectiveClassFilter === 'ALL' &&
      statusFilter === 'ALL' &&
      !q
    ) {
      return paidFines;
    }
    return paidFines.filter((item) => {
      if (q) {
        const text = `${item.sessionName || ''} ${item.classCode || ''} ${item.studentName || ''} ${item.studentId || ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      if (
        courseFilter === 'ALL' &&
        effectiveClassFilter === 'ALL' &&
        statusFilter === 'ALL'
      ) {
        return true;
      }
      if (allowedSessionIds.has(item.sessionId)) return true;
      if (
        effectiveClassFilter !== 'ALL' &&
        (item.classCode || '').toUpperCase() === effectiveClassFilter
      ) {
        return true;
      }
      return false;
    });
  }, [
    paidFines,
    filteredSessions,
    courseFilter,
    effectiveClassFilter,
    statusFilter,
    searchQuery,
  ]);

  const controlsSlot = (
    <View style={styles.controlsGroup}>
      <LabPeriodFilter
        value={period}
        selectedDateKey={selectedDateKey}
        onChange={(nextPeriod) => {
          setPeriod(nextPeriod);
          setSelectedDateKey(null);
        }}
        onOpenCalendar={() => setCalendarVisible(true)}
        onClearDate={() => setSelectedDateKey(null)}
      />

      <LabFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        courseFilter={courseFilter}
        availableCourses={availableCourses}
        onCourseChange={(course) => {
          setCourseFilter(course);
          setClassFilter('ALL');
        }}
        classFilter={effectiveClassFilter}
        availableClasses={availableClasses}
        onClassChange={setClassFilter}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        onReset={() => {
          setSearchQuery('');
          setCourseFilter('ALL');
          setClassFilter('ALL');
          setStatusFilter('ALL');
        }}
      />
    </View>
  );

  return (
    <Screen
      scroll
      withBottomNavPadding
      refreshing={refreshing}
      onRefresh={handleRefresh}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <AppText variant="caption" color={Colors.primary} weight="bold">
            PORTAL ASISTEN LABORATORIUM (ASLAB)
          </AppText>
          <Badge
            label={`Sync ${formatTime(lastSyncedIso)}`}
            variant="open"
            size="sm"
            showDot
          />
        </View>
        <AppText variant="h1" style={styles.title}>
          Dashboard & Kalender Lab
        </AppText>
      </View>

      <LiveClock variant="light" />

      {/* Ringkasan Hero + Filter + Grid Menu 3x2 + Preview Sedang Berlangsung */}
      <LabDashboardStats
        labs={filteredLabs}
        classes={filteredClasses}
        sessions={filteredSessions}
        users={users}
        paidFines={filteredPaidFines}
        period={period}
        selectedDateKey={selectedDateKey}
        controlsSlot={controlsSlot}
        onSelectLab={(lab) => {
          setSelectedLab(lab);
          setModalVisible(true);
        }}
        onOpenMissedPage={() => router.push('/aslab/missed' as Href)}
      />

      {/* Kalender Jadwal Terisi (Modal Mengambang) */}
      <LabScheduleCalendar
        visible={calendarVisible}
        onClose={() => setCalendarVisible(false)}
        sessions={filteredSessions}
        selectedDateKey={selectedDateKey}
        onSelectDateKey={setSelectedDateKey}
      />

      <LabConfigModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        initialLab={selectedLab}
        aslabId={currentUser.id}
        aslabName={currentUser.name}
        onSuccess={(saved) => {
          setFeedback({
            visible: true,
            title: 'Konfigurasi Lab Diperbarui',
            message: `${saved.name} (${saved.courseName || '-'}) berhasil diperbarui dan disinkronkan ke Firestore.`,
          });
        }}
      />

      <FeedbackModal
        visible={feedback.visible}
        type="success"
        title={feedback.title}
        message={feedback.message}
        primaryLabel="Mengerti"
        onPrimary={() => setFeedback((prev) => ({ ...prev, visible: false }))}
        onClose={() => setFeedback((prev) => ({ ...prev, visible: false }))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.md,
  },
  header: {
    paddingTop: Spacing.xs,
    gap: 2,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  title: {
    marginTop: 2,
  },
  controlsGroup: {
    gap: Spacing.sm,
  },
});
