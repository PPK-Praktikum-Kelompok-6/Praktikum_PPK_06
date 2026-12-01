import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { FeedbackModal } from '@/components/ui/FeedbackModal';
import { Icon } from '@/components/ui/Icon';
import { LiveClock } from '@/components/ui/LiveClock';
import { Screen } from '@/components/ui/Screen';
import { normalizeCourseName, OFFICIAL_COURSES } from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { LabConfigModal } from '@/features/labs/components/LabConfigModal';
import { LabDashboardStats } from '@/features/labs/components/LabDashboardStats';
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
import { PracticalClass, PracticalSession, SessionStatus } from '@/types/attendance';
import { LabLocation } from '@/types/lab';
import { formatTime } from '@/utils/formatTime';
import {
  filterClassesForAslab,
  filterLabsForAslab,
  filterSessionsForAslab,
} from '@/utils/labCalendar';

const STATUS_FILTER_OPTIONS: { key: 'ALL' | SessionStatus; label: string }[] = [
  { key: 'ALL', label: 'Semua Status' },
  { key: 'OPEN', label: 'Berlangsung' },
  { key: 'NOT_STARTED', label: 'Belum Mulai' },
  { key: 'CLOSED', label: 'Sudah Ditutup' },
];

export default function AslabDashboardScreen() {
  const { currentUser } = useCurrentUser();
  const [period, setPeriod] = useState<DashboardPeriod>('month');
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SessionStatus>('ALL');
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
        statusFilter
      ),
    [sessions, courseFilter, effectiveClassFilter, statusFilter]
  );

  const filteredClasses = useMemo(
    () => filterClassesForAslab(classes, courseFilter, effectiveClassFilter),
    [classes, courseFilter, effectiveClassFilter]
  );

  const filteredLabs = useMemo(
    () =>
      filterLabsForAslab(
        labs,
        sessions,
        classes,
        courseFilter,
        effectiveClassFilter
      ),
    [labs, sessions, classes, courseFilter, effectiveClassFilter]
  );

  const filteredPaidFines = useMemo(() => {
    const allowedSessionIds = new Set(filteredSessions.map((s) => s.id));
    if (
      courseFilter === 'ALL' &&
      effectiveClassFilter === 'ALL' &&
      statusFilter === 'ALL'
    ) {
      return paidFines;
    }
    return paidFines.filter((item) => {
      if (allowedSessionIds.has(item.sessionId)) return true;
      if (
        effectiveClassFilter !== 'ALL' &&
        (item.classCode || '').toUpperCase() === effectiveClassFilter
      ) {
        return true;
      }
      return false;
    });
  }, [paidFines, filteredSessions, courseFilter, effectiveClassFilter, statusFilter]);

  const hasActiveFilters =
    courseFilter !== 'ALL' ||
    effectiveClassFilter !== 'ALL' ||
    statusFilter !== 'ALL';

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
        <AppText variant="bodySm" color={Colors.textSecondary}>
          Sinkronisasi otomatis seluruh database kelas, laboratorium, jadwal kalender, status berlangsung/tutup, dan denda.
        </AppText>
      </View>

      <LiveClock variant="light" />

      {/* Panel Filter Praktikum, Kelas, Status, & Periode */}
      <Card variant="flat" padding="md" style={styles.filterCard}>
        <View style={styles.filterHeaderRow}>
          <View style={styles.inlineRow}>
            <Icon name="filter-outline" size={16} color={Colors.primary} />
            <AppText variant="bodySm" weight="bold">
              Filter Kelas & Praktikum
            </AppText>
          </View>
          {hasActiveFilters ? (
            <Pressable
              onPress={() => {
                setCourseFilter('ALL');
                setClassFilter('ALL');
                setStatusFilter('ALL');
              }}
              style={styles.resetBtn}
            >
              <AppText variant="caption" weight="bold" color={Colors.danger}>
                Reset Filter
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {/* Filter Mata Kuliah / Praktikum */}
        <View style={styles.filterGroup}>
          <AppText variant="caption" color={Colors.textMuted} weight="semibold">
            PRAKTIKUM / MATA KULIAH
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            <Pressable
              onPress={() => {
                setCourseFilter('ALL');
                setClassFilter('ALL');
              }}
              style={[
                styles.filterChip,
                courseFilter === 'ALL' && styles.filterChipActive,
              ]}
            >
              <AppText
                variant="caption"
                weight={courseFilter === 'ALL' ? 'bold' : 'medium'}
                color={courseFilter === 'ALL' ? Colors.textWhite : Colors.textSecondary}
              >
                Semua Praktikum
              </AppText>
            </Pressable>
            {availableCourses.map((course) => {
              const active = courseFilter === course;
              return (
                <Pressable
                  key={course}
                  onPress={() => {
                    setCourseFilter(course);
                    setClassFilter('ALL');
                  }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <AppText
                    variant="caption"
                    weight={active ? 'bold' : 'medium'}
                    color={active ? Colors.textWhite : Colors.textSecondary}
                  >
                    {course}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Filter Kelas */}
        <View style={styles.filterGroup}>
          <AppText variant="caption" color={Colors.textMuted} weight="semibold">
            KELAS PRAKTIKUM
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            <Pressable
              onPress={() => setClassFilter('ALL')}
              style={[
                styles.filterChip,
                effectiveClassFilter === 'ALL' && styles.filterChipActive,
              ]}
            >
              <AppText
                variant="caption"
                weight={effectiveClassFilter === 'ALL' ? 'bold' : 'medium'}
                color={
                  effectiveClassFilter === 'ALL'
                    ? Colors.textWhite
                    : Colors.textSecondary
                }
              >
                Semua Kelas ({availableClasses.length})
              </AppText>
            </Pressable>
            {availableClasses.map((code) => {
              const active = effectiveClassFilter === code;
              return (
                <Pressable
                  key={code}
                  onPress={() => setClassFilter(code)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <AppText
                    variant="caption"
                    weight={active ? 'bold' : 'medium'}
                    color={active ? Colors.textWhite : Colors.textSecondary}
                  >
                    Kelas {code}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Filter Status Lab/Sesi */}
        <View style={styles.filterGroup}>
          <AppText variant="caption" color={Colors.textMuted} weight="semibold">
            STATUS PELAKSANAAN
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {STATUS_FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setStatusFilter(opt.key)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <AppText
                    variant="caption"
                    weight={active ? 'bold' : 'medium'}
                    color={active ? Colors.textWhite : Colors.textSecondary}
                  >
                    {opt.label}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Card>

      {/* Filter Periode Waktu & Tombol Kalender Mengambang */}
      <LabPeriodFilter
        value={period}
        selectedDateKey={selectedDateKey}
        onChange={(nextPeriod) => {
          setPeriod(nextPeriod);
          setSelectedDateKey(null);
        }}
        onOpenCalendar={() => setCalendarVisible(true)}
        onClearDate={() => setSelectedDateKey(null)}
        style={styles.filterBar}
      />

      {/* Kalender Jadwal Terisi (Modal Mengambang) */}
      <LabScheduleCalendar
        visible={calendarVisible}
        onClose={() => setCalendarVisible(false)}
        sessions={filteredSessions}
        selectedDateKey={selectedDateKey}
        onSelectDateKey={setSelectedDateKey}
      />

      {/* Ringkasan Pemantauan, Database Lab & Kelas, serta Keuangan Denda */}
      <LabDashboardStats
        labs={filteredLabs}
        classes={filteredClasses}
        sessions={filteredSessions}
        users={users}
        paidFines={filteredPaidFines}
        period={period}
        selectedDateKey={selectedDateKey}
        onSelectLab={(lab) => {
          setSelectedLab(lab);
          setModalVisible(true);
        }}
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
    gap: 4,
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
  filterCard: {
    gap: Spacing.sm,
  },
  filterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  resetBtn: {
    paddingVertical: 2,
    paddingHorizontal: Spacing.xs,
  },
  filterGroup: {
    gap: 4,
  },
  chipsScroll: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  filterChip: {
    paddingVertical: Spacing.xs + 1,
    paddingHorizontal: Spacing.sm + 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  filterBar: {
    marginBottom: Spacing.xxs,
  },
});
