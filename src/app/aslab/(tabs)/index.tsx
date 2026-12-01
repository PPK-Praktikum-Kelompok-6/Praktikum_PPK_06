import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AcademicPeriodBanner } from '@/components/ui/AcademicPeriodBanner';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { FeedbackModal } from '@/components/ui/FeedbackModal';
import { Icon } from '@/components/ui/Icon';
import { LiveClock } from '@/components/ui/LiveClock';
import { Screen } from '@/components/ui/Screen';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
import { LabConfigModal } from '@/features/labs/components/LabConfigModal';
import { LabDashboardStats } from '@/features/labs/components/LabDashboardStats';
import { LabHierarchicalFilterModal } from '@/features/labs/components/LabHierarchicalFilterModal';
import { LabPeriodFilter } from '@/features/labs/components/LabPeriodFilter';
import { LabScheduleCalendar } from '@/features/labs/components/LabScheduleCalendar';
import { LabSessionSummaryModal } from '@/features/labs/components/LabSessionSummaryModal';
import { subscribeAllClasses } from '@/services/admin';
import { AuthUser, subscribeAllUsers } from '@/services/auth';
import {
  DashboardPeriod,
  getLabs,
  isDateInDashboardPeriod,
  LabFinancialRecord,
  subscribeLabs,
  subscribePaidFinesAndPayments,
} from '@/services/labs';
import {
  checkAndAutoCloseExpiredSessions,
  subscribeAllSessions,
} from '@/services/sessions';
import { useAcademicPeriod } from '@/store/academicPeriod';
import { useCurrentUser } from '@/store/hooks';
import { PracticalClass, PracticalSession } from '@/types/attendance';
import { LabLocation } from '@/types/lab';
import { formatDateIndonesian, formatTime } from '@/utils/formatTime';
import {
  AslabHierarchyFilter,
  filterClassesByHierarchy,
  filterLabsByHierarchy,
  filterSessionsByHierarchy,
  getSessionDateKey,
} from '@/utils/labCalendar';

const PERIOD_RANGE_LABELS: Record<DashboardPeriod, string> = {
  day: 'Hari Ini',
  week: 'Minggu Ini',
  month: 'Bulan Ini',
};

export default function AslabDashboardScreen() {
  const { currentUser } = useCurrentUser();
  const { effectivePeriod, periodTheme } = useAcademicPeriod();

  const [period, setPeriod] = useState<DashboardPeriod>('month');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [sessionSummaryVisible, setSessionSummaryVisible] = useState(false);

  const [hierarchyFilter, setHierarchyFilter] = useState<AslabHierarchyFilter>({
    period: effectivePeriod,
    semester: 'ALL',
    course: 'ALL',
    classLetter: 'ALL',
    branchCode: 'ALL',
    status: 'ALL',
    scopeToActivePeriod: true,
  });

  const activeFilter: AslabHierarchyFilter = useMemo(() => {
    if (hierarchyFilter.period !== effectivePeriod) {
      return {
        period: effectivePeriod,
        semester: 'ALL',
        course: 'ALL',
        classLetter: 'ALL',
        branchCode: 'ALL',
        status: 'ALL',
        scopeToActivePeriod: true,
      };
    }
    return hierarchyFilter;
  }, [hierarchyFilter, effectivePeriod]);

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

  // Sinkronisasi Real-Time otomatis seluruh koleksi database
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

  // Tutup otomatis sesi OPEN yang telah melewati batas waktu selesai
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

  const filteredSessions = useMemo(
    () => filterSessionsByHierarchy(sessions, activeFilter),
    [sessions, activeFilter]
  );

  const filteredClasses = useMemo(
    () => filterClassesByHierarchy(classes, activeFilter),
    [classes, activeFilter]
  );

  const filteredLabs = useMemo(
    () => filterLabsByHierarchy(labs, sessions, classes, activeFilter),
    [labs, sessions, classes, activeFilter]
  );

  const filteredPaidFines = useMemo(() => {
    const allowedSessionIds = new Set(filteredSessions.map((s) => s.id));
    const hasSpecificFilter =
      activeFilter.semester !== 'ALL' ||
      activeFilter.course !== 'ALL' ||
      activeFilter.classLetter !== 'ALL' ||
      activeFilter.branchCode !== 'ALL' ||
      activeFilter.status !== 'ALL';

    if (!hasSpecificFilter && activeFilter.scopeToActivePeriod === false) {
      return paidFines;
    }

    return paidFines.filter((item) => {
      if (allowedSessionIds.has(item.sessionId)) return true;
      if (
        activeFilter.branchCode !== 'ALL' &&
        (item.classCode || '').toUpperCase() ===
          activeFilter.branchCode.toUpperCase()
      ) {
        return true;
      }
      return false;
    });
  }, [paidFines, filteredSessions, activeFilter]);

  // Sesi untuk modal Ringkasan Sesi (disaring berdasarkan tanggal kalender atau periode)
  const rangedSessions = useMemo(
    () =>
      filteredSessions.filter((s) =>
        selectedDateKey
          ? getSessionDateKey(s.date) === selectedDateKey
          : isDateInDashboardPeriod(s.date, period)
      ),
    [filteredSessions, selectedDateKey, period]
  );

  const ongoingSessions = useMemo(
    () =>
      (selectedDateKey ? rangedSessions : filteredSessions).filter(
        (s) => s.status === 'OPEN'
      ),
    [selectedDateKey, rangedSessions, filteredSessions]
  );

  const upcomingSessions = useMemo(
    () =>
      rangedSessions
        .filter((s) => s.status === 'NOT_STARTED')
        .sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    [rangedSessions]
  );

  const closedSessions = useMemo(
    () =>
      rangedSessions
        .filter((s) => s.status === 'CLOSED')
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [rangedSessions]
  );

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (activeFilter.semester !== 'ALL') {
      parts.push(`Smt ${activeFilter.semester}`);
    }
    if (activeFilter.course !== 'ALL') {
      parts.push(activeFilter.course);
    }
    if (activeFilter.branchCode !== 'ALL') {
      parts.push(`Cabang ${activeFilter.branchCode}`);
    } else if (activeFilter.classLetter !== 'ALL') {
      parts.push(`Kelas ${activeFilter.classLetter}`);
    }
    if (activeFilter.status !== 'ALL') {
      parts.push(
        activeFilter.status === 'OPEN'
          ? 'Berlangsung'
          : activeFilter.status === 'NOT_STARTED'
          ? 'Belum Mulai'
          : 'Ditutup'
      );
    }
    return parts.length > 0 ? parts.join(' • ') : `Semua (${periodTheme.shortTitle})`;
  }, [activeFilter, periodTheme.shortTitle]);

  const activeFilterCount =
    (activeFilter.semester !== 'ALL' ? 1 : 0) +
    (activeFilter.course !== 'ALL' ? 1 : 0) +
    (activeFilter.classLetter !== 'ALL' ? 1 : 0) +
    (activeFilter.branchCode !== 'ALL' ? 1 : 0) +
    (activeFilter.status !== 'ALL' ? 1 : 0);

  const activeRangeLabel = selectedDateKey
    ? formatDateIndonesian(selectedDateKey)
    : PERIOD_RANGE_LABELS[period];

  const resetHierarchyFilters = () => {
    setHierarchyFilter({
      period: effectivePeriod,
      semester: 'ALL',
      course: 'ALL',
      classLetter: 'ALL',
      branchCode: 'ALL',
      status: 'ALL',
      scopeToActivePeriod: true,
    });
  };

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
          <AppText
            variant="caption"
            color={periodTheme.accentDark}
            weight="bold"
          >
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
          Pemantauan lab, kelas, jadwal kalender, dan keuangan denda secara ringkas & real-time.
        </AppText>
      </View>

      <AcademicPeriodBanner />

      <LiveClock variant="light" />

      {/* Dua Tombol Ringkas Mengambang: Filter Bertingkat + Ringkasan Sesi */}
      <View style={styles.compactActionsRow}>
        <Pressable
          onPress={() => setFilterModalVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Buka filter bertingkat praktikum"
          style={({ pressed }) => [
            styles.compactActionBtn,
            activeFilterCount > 0 && {
              borderColor: periodTheme.accentColor,
              backgroundColor: periodTheme.accentBg,
            },
            pressed && styles.compactActionPressed,
          ]}
        >
          <View
            style={[
              styles.actionIconCircle,
              { backgroundColor: periodTheme.accentBg },
            ]}
          >
            <Icon
              name="funnel-outline"
              size={16}
              color={periodTheme.accentColor}
            />
          </View>
          <View style={styles.actionTextCol}>
            <AppText variant="bodySm" weight="bold" numberOfLines={1}>
              Filter Bertingkat{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </AppText>
            <AppText variant="caption" color={Colors.textMuted} numberOfLines={1}>
              {activeFilterSummary}
            </AppText>
          </View>
          <Icon name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <Pressable
          onPress={() => setSessionSummaryVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Buka ringkasan sesi praktikum"
          style={({ pressed }) => [
            styles.compactActionBtn,
            pressed && styles.compactActionPressed,
          ]}
        >
          <View
            style={[
              styles.actionIconCircle,
              { backgroundColor: Colors.successBg },
            ]}
          >
            <Icon name="pulse-outline" size={16} color={Colors.success} />
          </View>
          <View style={styles.actionTextCol}>
            <AppText variant="bodySm" weight="bold" numberOfLines={1}>
              Ringkasan Sesi
            </AppText>
            <AppText variant="caption" color={Colors.textMuted} numberOfLines={1}>
              {ongoingSessions.length} Live • {upcomingSessions.length} Nanti •{' '}
              {closedSessions.length} Tutup
            </AppText>
          </View>
          <Icon name="open-outline" size={15} color={Colors.textMuted} />
        </Pressable>
      </View>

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

      {/* Modal Filter Bertingkat Mengambang */}
      <LabHierarchicalFilterModal
        visible={filterModalVisible}
        onClose={() => setFilterModalVisible(false)}
        value={activeFilter}
        onChange={(next) => setHierarchyFilter(next)}
        onReset={resetHierarchyFilters}
      />

      {/* Modal Ringkasan Sesi Mengambang */}
      <LabSessionSummaryModal
        visible={sessionSummaryVisible}
        onClose={() => setSessionSummaryVisible(false)}
        ongoingSessions={ongoingSessions}
        upcomingSessions={upcomingSessions}
        closedSessions={closedSessions}
        rangeLabel={activeRangeLabel}
      />

      {/* Kalender Jadwal Terisi (Modal Mengambang) */}
      <LabScheduleCalendar
        visible={calendarVisible}
        onClose={() => setCalendarVisible(false)}
        sessions={filteredSessions}
        selectedDateKey={selectedDateKey}
        onSelectDateKey={setSelectedDateKey}
      />

      {/* Ringkasan Utama, Database Lab & Kelas, serta Keuangan Denda */}
      <LabDashboardStats
        labs={filteredLabs}
        classes={filteredClasses}
        sessions={filteredSessions}
        users={users}
        paidFines={filteredPaidFines}
        period={period}
        selectedDateKey={selectedDateKey}
        hideInlineSessionLists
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
  compactActionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  compactActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
    ...Shadows.sm,
  },
  compactActionPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  actionIconCircle: {
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextCol: {
    flex: 1,
    gap: 1,
  },
  filterBar: {
    marginBottom: Spacing.xxs,
  },
});
