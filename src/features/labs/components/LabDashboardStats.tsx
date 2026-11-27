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
import { PracticalSession } from '@/types/attendance';
import { LabLocation } from '@/types/lab';
import { formatDateIndonesian, formatTime } from '@/utils/formatTime';
import {
  DEFAULT_FINE_AMOUNT,
  DEFAULT_GRACE_PERIOD_MINUTES,
  formatRupiah,
} from '@/utils/lateness';

export interface LabDashboardStatsProps {
  labs: LabLocation[];
  sessions: PracticalSession[];
  users: AuthUser[];
  paidFines: LabFinancialRecord[];
  period: DashboardPeriod;
  onSelectLab?: (lab: LabLocation) => void;
}

const PERIOD_LABELS: Record<DashboardPeriod, string> = {
  day: 'Hari Ini',
  week: 'Minggu Ini',
  month: 'Bulan Ini',
};

export function LabDashboardStats({
  labs,
  sessions,
  users,
  paidFines,
  period,
  onSelectLab,
}: LabDashboardStatsProps) {
  const uniqueAssignedStudents = new Set<string>();
  labs.forEach((lab) => {
    (lab.assignedStudentIds ?? []).forEach((id) => uniqueAssignedStudents.add(id));
  });
  const totalStudentsInSystem = users.filter((u) => u.role === 'STUDENT').length;
  const totalManagedStudents =
    uniqueAssignedStudents.size > 0
      ? uniqueAssignedStudents.size
      : totalStudentsInSystem;

  const labStatuses = buildLabStatusesOverview(labs, sessions);

  const periodSessions = sessions.filter((s) =>
    isDateInDashboardPeriod(s.date, period)
  );
  const ongoingAndUpcoming = periodSessions
    .filter((s) => s.status === 'OPEN' || s.status === 'NOT_STARTED')
    .sort((a, b) => {
      if (a.status === 'OPEN' && b.status !== 'OPEN') return -1;
      if (a.status !== 'OPEN' && b.status === 'OPEN') return 1;
      return (a.date || '').localeCompare(b.date || '');
    });

  const completedHistory = periodSessions
    .filter((s) => s.status === 'CLOSED')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const periodPaidFines = paidFines.filter((item) =>
    isDateInDashboardPeriod(item.paidAt, period)
  );
  const totalRevenue = periodPaidFines.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );

  const openSessionsCount = sessions.filter((s) => s.status === 'OPEN').length;

  return (
    <View style={styles.container}>
      {/* Hero Ringkasan Keberlangsungan Laboratorium */}
      <Card variant="hero" padding="lg" style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <View>
            <AppText variant="caption" color={Colors.textWhiteMuted} weight="bold">
              RINGKASAN LABORATORIUM ({PERIOD_LABELS[period].toUpperCase()})
            </AppText>
            <AppText variant="h2" color={Colors.textWhite} style={styles.heroTitle}>
              Keberlangsungan Praktikum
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
              Total Lab Dikelola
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
              {openSessionsCount}
            </AppText>
            <AppText variant="caption" color={Colors.textWhiteMuted}>
              Sesi Berlangsung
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

      {/* 1. Status Kegiatan Setiap Laboratorium */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <BoxIcon name="buildings" size={18} color={Colors.primary} />
          <AppText variant="title">Status Kegiatan Laboratorium</AppText>
        </View>

        {labStatuses.length === 0 ? (
          <EmptyState
            title="Belum Ada Laboratorium"
            message="Tambahkan laboratorium melalui tab Kelola Lab atau Bulk Insert."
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
                  ? 'Selesai'
                  : 'Standby';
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
                      Belum ada jadwal kegiatan tercatat untuk laboratorium ini.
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

      {/* 2. Jadwal Praktikum Berlangsung & Mendatang */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <BoxIcon name="clock" size={18} color={Colors.primary} />
          <AppText variant="title">
            Jadwal Berlangsung & Mendatang ({PERIOD_LABELS[period]})
          </AppText>
        </View>

        {ongoingAndUpcoming.length === 0 ? (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Tidak ada jadwal berlangsung atau mendatang pada periode{' '}
              {PERIOD_LABELS[period].toLowerCase()}.
            </AppText>
          </Card>
        ) : (
          <View style={styles.cardsStack}>
            {ongoingAndUpcoming.map((session) => (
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
                  <Badge
                    label={session.status === 'OPEN' ? 'Berlangsung' : 'Akan Datang'}
                    variant={session.status === 'OPEN' ? 'open' : 'waiting'}
                    size="sm"
                    showDot
                  />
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

      {/* 3. Riwayat Kegiatan Laboratorium */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Icon name="checkmark-done-circle-outline" size={19} color={Colors.success} />
          <AppText variant="title">
            Riwayat Kegiatan Lab ({PERIOD_LABELS[period]})
          </AppText>
        </View>

        {completedHistory.length === 0 ? (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Belum ada kegiatan laboratorium yang selesai pada periode{' '}
              {PERIOD_LABELS[period].toLowerCase()}.
            </AppText>
          </Card>
        ) : (
          <View style={styles.cardsStack}>
            {completedHistory.map((session) => (
              <Card key={session.id} variant="flat" padding="md" style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.titleCol}>
                    <AppText variant="bodySm" weight="bold">
                      {session.courseName} (Kelas {session.classCode})
                    </AppText>
                    <AppText variant="caption" color={Colors.textMuted}>
                      {session.room} • {formatDateIndonesian(session.date)} ({session.timeSlot})
                    </AppText>
                  </View>
                  <Badge label="Selesai" variant="closed" size="sm" />
                </View>
              </Card>
            ))}
          </View>
        )}
      </View>

      {/* 4. Riwayat Keuangan Hasil Denda Praktikum */}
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
              Belum ada pembayaran denda yang lunas (`PAID` / `success`) pada periode{' '}
              {PERIOD_LABELS[period].toLowerCase()}.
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
