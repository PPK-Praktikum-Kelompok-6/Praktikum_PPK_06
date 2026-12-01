import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { AuthUser } from '@/services/auth';
import {
  buildLabStatusesOverview,
  DashboardPeriod,
  isDateInDashboardPeriod,
  LabFinancialRecord,
} from '@/services/labs';
import { PracticalClass, PracticalSession } from '@/types/attendance';
import { LabLocation } from '@/types/lab';
import { formatDateIndonesian, formatTime } from '@/utils/formatTime';
import { getSessionDateKey } from '@/utils/labCalendar';
import {
  DEFAULT_FINE_AMOUNT,
  DEFAULT_GRACE_PERIOD_MINUTES,
  formatRupiah,
} from '@/utils/lateness';

export interface LabDashboardStatsProps {
  labs: LabLocation[];
  classes: PracticalClass[];
  sessions: PracticalSession[];
  users: AuthUser[];
  paidFines: LabFinancialRecord[];
  period: DashboardPeriod;
  selectedDateKey?: string | null;
  hideInlineSessionLists?: boolean;
  onSelectLab?: (lab: LabLocation) => void;
}

const PERIOD_LABELS: Record<DashboardPeriod, string> = {
  day: 'Hari Ini',
  week: 'Minggu Ini',
  month: 'Bulan Ini',
};

export function LabDashboardStats({
  labs,
  classes,
  sessions,
  users,
  paidFines,
  period,
  selectedDateKey = null,
  hideInlineSessionLists = false,
  onSelectLab,
}: LabDashboardStatsProps) {
  const uniqueAssignedStudents = new Set<string>();
  labs.forEach((lab) => {
    (lab.assignedStudentIds ?? []).forEach((id) => uniqueAssignedStudents.add(id));
  });
  classes.forEach((cls) => {
    (cls.studentIds ?? []).forEach((id) => uniqueAssignedStudents.add(id));
  });
  const totalStudentsInSystem = users.filter((u) => u.role === 'STUDENT').length;
  const totalManagedStudents =
    uniqueAssignedStudents.size > 0
      ? uniqueAssignedStudents.size
      : totalStudentsInSystem;

  const activeRangeLabel = selectedDateKey
    ? formatDateIndonesian(selectedDateKey)
    : PERIOD_LABELS[period];

  const periodSessions = sessions.filter((s) =>
    selectedDateKey
      ? getSessionDateKey(s.date) === selectedDateKey
      : isDateInDashboardPeriod(s.date, period)
  );
  const labStatuses = buildLabStatusesOverview(
    labs,
    selectedDateKey ? periodSessions : sessions
  );
  const ongoingSessions = (selectedDateKey ? periodSessions : sessions).filter(
    (s) => s.status === 'OPEN'
  );
  const upcomingSessions = periodSessions
    .filter((s) => s.status === 'NOT_STARTED')
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const closedSessions = periodSessions
    .filter((s) => s.status === 'CLOSED')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const periodPaidFines = paidFines.filter((item) =>
    selectedDateKey
      ? getSessionDateKey(item.paidAt) === selectedDateKey
      : isDateInDashboardPeriod(item.paidAt, period)
  );
  const totalRevenue = periodPaidFines.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );

  return (
    <View style={styles.container}>
      {/* Hero Ringkasan Keberlangsungan Laboratorium */}
      <Card variant="hero" padding="lg" style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <View>
            <AppText variant="caption" color={Colors.textWhiteMuted} weight="bold">
              RINGKASAN LABORATORIUM ({activeRangeLabel.toUpperCase()})
            </AppText>
            <AppText variant="h2" color={Colors.textWhite} style={styles.heroTitle}>
              Keberlangsungan & Database
            </AppText>
          </View>
          <View style={styles.heroIconWrap}>
            <BoxIcon name="bar-chart-big" size={22} color={Colors.textWhite} />
          </View>
        </View>

        <View style={styles.metricsGrid}>
          <View style={styles.metricBox}>
            <AppText variant="h1" color={Colors.textWhite}>
              {labs.length}
            </AppText>
            <AppText variant="caption" color={Colors.textWhiteMuted}>
              Lab Tersedia ({classes.length} Kelas)
            </AppText>
          </View>
          <View style={styles.metricBox}>
            <AppText variant="h1" color={Colors.textWhite}>
              {totalManagedStudents}
            </AppText>
            <AppText variant="caption" color={Colors.textWhiteMuted}>
              Praktikan Terdaftar
            </AppText>
          </View>
          <View style={styles.metricBox}>
            <AppText variant="h1" color={Colors.textWhite}>
              {ongoingSessions.length}
            </AppText>
            <AppText variant="caption" color={Colors.textWhiteMuted}>
              Sedang Berlangsung ({closedSessions.length} Ditutup)
            </AppText>
          </View>
          <View style={styles.metricBox}>
            <AppText variant="title" color={Colors.textWhite} weight="bold" numberOfLines={1}>
              {formatRupiah(totalRevenue)}
            </AppText>
            <AppText variant="caption" color={Colors.textWhiteMuted}>
              Denda Terbayar
            </AppText>
          </View>
        </View>
      </Card>

      {/* 1-3. Daftar Sesi Berlangsung, Ditutup, & Mendatang (opsional disembunyikan saat memakai modal ringkas) */}
      {!hideInlineSessionLists ? (
        <>
          {/* 1. Pemantauan Langsung: Lab & Sesi Sedang Berlangsung vs Sudah Ditutup */}
          <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Icon name="pulse-outline" size={19} color={Colors.success} />
          <AppText variant="title">
            Pemantauan Lab Berlangsung ({ongoingSessions.length})
          </AppText>
        </View>

        {ongoingSessions.length === 0 ? (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Saat ini tidak ada praktikum yang sedang berlangsung sesuai filter aktif.
            </AppText>
          </Card>
        ) : (
          <View style={styles.cardsStack}>
            {ongoingSessions.map((session) => (
              <Card key={session.id} variant="accent" padding="md" style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.titleCol}>
                    <AppText variant="bodySm" weight="bold">
                      {session.courseName} (Kelas {session.classCode})
                    </AppText>
                    <AppText variant="caption" color={Colors.primaryDark}>
                      Asprak: {session.assistantName}
                    </AppText>
                  </View>
                  <Badge label="Sedang Berlangsung" variant="open" size="sm" showDot />
                </View>
                <View style={styles.metaRowWrap}>
                  <View style={styles.inlineMeta}>
                    <Icon name="location-outline" size={14} color={Colors.primary} />
                    <AppText variant="caption" color={Colors.textSecondary}>
                      {session.deliveryMode === 'ONLINE' ? 'Daring (Online)' : session.room}
                    </AppText>
                  </View>
                  <View style={styles.inlineMeta}>
                    <Icon name="time-outline" size={14} color={Colors.primary} />
                    <AppText variant="caption" color={Colors.textSecondary}>
                      {formatDateIndonesian(session.date)} • {session.timeSlot}
                    </AppText>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}
      </View>

      {/* 2. Pemantauan Lab & Sesi Sudah Ditutup */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Icon name="lock-closed-outline" size={18} color={Colors.textSecondary} />
          <AppText variant="title">
            Lab & Sesi Sudah Ditutup ({closedSessions.length} • {activeRangeLabel})
          </AppText>
        </View>

        {closedSessions.length === 0 ? (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Belum ada sesi praktikum yang ditutup pada{' '}
              {selectedDateKey
                ? `tanggal ${activeRangeLabel}`
                : `periode ${activeRangeLabel.toLowerCase()}`}
              .
            </AppText>
          </Card>
        ) : (
          <View style={styles.cardsStack}>
            {closedSessions.map((session) => (
              <Card key={session.id} variant="flat" padding="md" style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.titleCol}>
                    <AppText variant="bodySm" weight="bold">
                      {session.courseName} (Kelas {session.classCode})
                    </AppText>
                    <AppText variant="caption" color={Colors.textMuted}>
                      {session.room} • {formatDateIndonesian(session.date)} ({session.timeSlot})
                    </AppText>
                    <AppText variant="caption" color={Colors.textMuted}>
                      Asprak: {session.assistantName}
                    </AppText>
                  </View>
                  <Badge label="Sudah Ditutup" variant="closed" size="sm" />
                </View>
              </Card>
            ))}
          </View>
        )}
      </View>

      {/* 3. Jadwal Praktikum Mendatang */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <BoxIcon name="clock" size={18} color={Colors.warning} />
          <AppText variant="title">
            Jadwal Akan Datang ({upcomingSessions.length} • {activeRangeLabel})
          </AppText>
        </View>

        {upcomingSessions.length === 0 ? (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Tidak ada jadwal mendatang pada{' '}
              {selectedDateKey
                ? `tanggal ${activeRangeLabel}`
                : `periode ${activeRangeLabel.toLowerCase()}`}
              .
            </AppText>
          </Card>
        ) : (
          <View style={styles.cardsStack}>
            {upcomingSessions.map((session) => (
              <Card key={session.id} variant="flat" padding="md" style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.titleCol}>
                    <AppText variant="bodySm" weight="bold">
                      {session.courseName} (Kelas {session.classCode})
                    </AppText>
                    <AppText variant="caption" color={Colors.textSecondary}>
                      Asprak: {session.assistantName}
                    </AppText>
                  </View>
                  <Badge label="Belum Mulai" variant="waiting" size="sm" showDot />
                </View>
                <View style={styles.metaRowWrap}>
                  <View style={styles.inlineMeta}>
                    <Icon name="location-outline" size={14} color={Colors.primary} />
                    <AppText variant="caption" color={Colors.textSecondary}>
                      {session.deliveryMode === 'ONLINE' ? 'Daring (Online)' : session.room}
                    </AppText>
                  </View>
                  <View style={styles.inlineMeta}>
                    <Icon name="time-outline" size={14} color={Colors.primary} />
                    <AppText variant="caption" color={Colors.textSecondary}>
                      {formatDateIndonesian(session.date)} • {session.timeSlot}
                    </AppText>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}
          </View>
        </>
      ) : null}

      {/* 4. Database Laboratorium Tersedia */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <BoxIcon name="buildings" size={18} color={Colors.primary} />
          <AppText variant="title">
            Database Laboratorium Tersedia ({labStatuses.length})
          </AppText>
        </View>

        {labStatuses.length === 0 ? (
          <EmptyState
            title="Tidak Ada Lab Sesuai Filter"
            message="Tidak ditemukan laboratorium yang cocok dengan filter praktikum atau kelas saat ini."
            iconName="business-outline"
          />
        ) : (
          <View style={styles.cardsStack}>
            {labStatuses.map(({ lab, status, activeSession, nextSession, lastSession }) => {
              const badgeVariant =
                status === 'OPEN'
                  ? 'open'
                  : status === 'NOT_STARTED'
                  ? 'waiting'
                  : 'closed';
              const badgeLabel =
                status === 'OPEN'
                  ? 'Berlangsung'
                  : status === 'NOT_STARTED'
                  ? 'Akan Datang'
                  : status === 'CLOSED'
                  ? 'Sudah Ditutup'
                  : 'Tersedia';
              const displaySession = activeSession || nextSession || lastSession;
              const grace = lab.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES;
              const fine = lab.fineAmount ?? DEFAULT_FINE_AMOUNT;

              return (
                <Card
                  key={lab.id}
                  variant="default"
                  padding="md"
                  onPress={onSelectLab ? () => onSelectLab(lab) : undefined}
                  style={styles.itemCard}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.titleCol}>
                      <AppText variant="title" weight="bold">
                        {lab.name}
                      </AppText>
                      <AppText variant="caption" color={Colors.textSecondary}>
                        {lab.building}
                        {lab.courseName ? ` • ${lab.courseName}` : ''}
                      </AppText>
                    </View>
                    <Badge
                      label={badgeLabel}
                      variant={badgeVariant}
                      size="sm"
                      showDot
                    />
                  </View>

                  {displaySession ? (
                    <View style={styles.sessionInfoBox}>
                      <View style={styles.inlineMeta}>
                        <BoxIcon name="calendar" size={14} color={Colors.primary} />
                        <AppText variant="bodySm" weight="semibold" style={styles.flexText}>
                          {displaySession.courseName} (Kelas {displaySession.classCode})
                        </AppText>
                      </View>
                      <View style={styles.metaRowWrap}>
                        <View style={styles.inlineMeta}>
                          <BoxIcon name="location" size={13} color={Colors.textMuted} />
                          <AppText variant="caption" color={Colors.textMuted}>
                            {displaySession.room}
                          </AppText>
                        </View>
                        <View style={styles.inlineMeta}>
                          <BoxIcon name="clock" size={13} color={Colors.textMuted} />
                          <AppText variant="caption" color={Colors.textMuted}>
                            {formatDateIndonesian(displaySession.date)} • {displaySession.timeSlot}
                          </AppText>
                        </View>
                      </View>
                    </View>
                  ) : (
                    <AppText variant="caption" color={Colors.textMuted}>
                      Laboratorium siap digunakan — belum ada jadwal sesi yang diisi.
                    </AppText>
                  )}

                  <View style={styles.policyFooter}>
                    <AppText variant="caption" color={Colors.textSecondary}>
                      {(lab.assignedStudentIds ?? []).length} Praktikan •{' '}
                      {(lab.assignedAssistantIds ?? []).length} Asprak
                    </AppText>
                    <AppText variant="caption" color={Colors.primaryDark} weight="semibold">
                      Radius {lab.radiusMeters}m • Telat {grace}m ({formatRupiah(fine)})
                    </AppText>
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </View>

      {/* 5. Database Kelas Praktikum Tersedia */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Icon name="school-outline" size={19} color={Colors.primary} />
          <AppText variant="title">
            Database Kelas Praktikum ({classes.length})
          </AppText>
        </View>

        {classes.length === 0 ? (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Tidak ada kelas yang cocok dengan filter praktikum atau kelas saat ini.
            </AppText>
          </Card>
        ) : (
          <View style={styles.cardsStack}>
            {classes.map((cls) => (
              <Card key={cls.id} variant="flat" padding="md" style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.classBadge}>
                    <AppText variant="title" weight="bold" color={Colors.primary}>
                      {cls.classCode}
                    </AppText>
                  </View>
                  <View style={styles.titleCol}>
                    <AppText variant="bodySm" weight="bold">
                      {cls.courseName || `Kelas ${cls.classCode}`}
                    </AppText>
                    <AppText variant="caption" color={Colors.textSecondary}>
                      {cls.room || 'Lab D'} • {(cls.studentIds ?? []).length} Praktikan
                    </AppText>
                    <AppText variant="caption" color={Colors.textMuted}>
                      Asprak:{' '}
                      {(cls.assistantNames && cls.assistantNames.length > 0
                        ? cls.assistantNames.join(', ')
                        : cls.assistantName) || 'Belum Ditugaskan'}
                    </AppText>
                  </View>
                  <Badge
                    label={cls.isOpen !== false ? 'Terbuka' : 'Ditutup'}
                    variant={cls.isOpen !== false ? 'open' : 'closed'}
                    size="sm"
                    showDot
                  />
                </View>
              </Card>
            ))}
          </View>
        )}
      </View>

      {/* 6. Riwayat Keuangan Hasil Denda Praktikum */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Icon name="wallet-outline" size={19} color={Colors.primary} />
          <AppText variant="title">
            Riwayat Keuangan Denda ({PERIOD_LABELS[period]})
          </AppText>
        </View>

        <Card variant="accent" padding="md" style={styles.financeSummaryCard}>
          <View style={styles.rowBetween}>
            <View>
              <AppText variant="caption" color={Colors.primaryDark} weight="bold">
                TOTAL PEMASUKAN DENDA LUNAS
              </AppText>
              <AppText variant="h2" color={Colors.primary}>
                {formatRupiah(totalRevenue)}
              </AppText>
            </View>
            <Badge
              label={`${periodPaidFines.length} Transaksi`}
              variant="primary"
              size="sm"
            />
          </View>
        </Card>

        {periodPaidFines.length === 0 ? (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Belum ada pembayaran denda yang lunas (`PAID` / `success`) pada{' '}
              {selectedDateKey
                ? `tanggal ${activeRangeLabel}`
                : `periode ${activeRangeLabel.toLowerCase()}`}
              .
            </AppText>
          </Card>
        ) : (
          <View style={styles.cardsStack}>
            {periodPaidFines.map((item) => (
              <Card key={item.id} variant="flat" padding="md" style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.titleCol}>
                    <AppText variant="bodySm" weight="bold">
                      {item.sessionName}
                      {item.classCode ? ` (${item.classCode})` : ''}
                    </AppText>
                    <AppText variant="caption" color={Colors.textSecondary}>
                      {item.studentName || item.studentId} •{' '}
                      {formatDateIndonesian(item.paidAt)} {formatTime(item.paidAt)}
                    </AppText>
                    {item.paymentType ? (
                      <AppText variant="caption" color={Colors.textMuted}>
                        Metode: {item.paymentType.toUpperCase()}
                      </AppText>
                    ) : null}
                  </View>
                  <View style={styles.amountCol}>
                    <AppText variant="bodySm" weight="bold" color={Colors.success}>
                      +{formatRupiah(item.amount)}
                    </AppText>
                    <Badge label="Lunas" variant="open" size="sm" />
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.lg,
  },
  heroCard: {
    gap: Spacing.md,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  heroTitle: {
    marginTop: 2,
  },
  heroIconWrap: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Colors.glassOverlay,
    borderWidth: 1,
    borderColor: Colors.midnightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  metricBox: {
    width: '47%',
    backgroundColor: Colors.glassOverlay,
    borderWidth: 1,
    borderColor: Colors.midnightBorder,
    borderRadius: Radius.md,
    padding: Spacing.sm + 2,
    gap: 2,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  cardsStack: {
    gap: Spacing.sm,
  },
  itemCard: {
    gap: Spacing.xs + 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  flexText: {
    flex: 1,
  },
  classBadge: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryBg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionInfoBox: {
    backgroundColor: Colors.surfaceSecondary,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    gap: Spacing.xs,
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaRowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  policyFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: Spacing.xs,
    gap: Spacing.xs,
  },
  financeSummaryCard: {
    marginBottom: Spacing.xxs,
  },
  amountCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
});
