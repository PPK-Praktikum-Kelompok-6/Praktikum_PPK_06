import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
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

type DashboardSectionKey =
  | 'ongoing'
  | 'closed'
  | 'upcoming'
  | 'labs'
  | 'classes'
  | 'fines';

export interface LabDashboardStatsProps {
  labs: LabLocation[];
  classes: PracticalClass[];
  sessions: PracticalSession[];
  users: AuthUser[];
  paidFines: LabFinancialRecord[];
  period: DashboardPeriod;
  selectedDateKey?: string | null;
<<<<<<< HEAD
  hideInlineSessionLists?: boolean;
=======
  controlsSlot?: React.ReactNode;
>>>>>>> main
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
<<<<<<< HEAD
  hideInlineSessionLists = false,
=======
  hideInlineSessionLists: _hideInlineSessionLists = false,
  controlsSlot,
>>>>>>> main
  onSelectLab,
}: LabDashboardStatsProps) {
  const insets = useSafeAreaInsets();
  const [activeSection, setActiveSection] =
    useState<DashboardSectionKey | null>(null);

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

  const menuTiles: {
    key: DashboardSectionKey;
    label: string;
    count: number;
    iconBg: string;
    renderIcon: () => React.ReactNode;
  }[] = [
    {
      key: 'ongoing',
      label: 'Berlangsung',
      count: ongoingSessions.length,
      iconBg: Colors.successBg,
      renderIcon: () => (
        <Icon name="pulse-outline" size={24} color={Colors.success} />
      ),
    },
    {
      key: 'closed',
      label: 'Sesi Ditutup',
      count: closedSessions.length,
      iconBg: Colors.surfaceSecondary,
      renderIcon: () => (
        <Icon name="lock-closed-outline" size={23} color={Colors.textSecondary} />
      ),
    },
    {
      key: 'upcoming',
      label: 'Akan Datang',
      count: upcomingSessions.length,
      iconBg: Colors.warningBg,
      renderIcon: () => (
        <BoxIcon name="clock" size={23} color={Colors.warning} />
      ),
    },
    {
      key: 'labs',
      label: 'Data Lab',
      count: labStatuses.length,
      iconBg: Colors.primaryBg,
      renderIcon: () => (
        <BoxIcon name="buildings" size={23} color={Colors.primary} />
      ),
    },
    {
      key: 'classes',
      label: 'Data Kelas',
      count: classes.length,
      iconBg: Colors.infoBg,
      renderIcon: () => (
        <Icon name="school-outline" size={24} color={Colors.info} />
      ),
    },
    {
      key: 'fines',
      label: 'Denda Lunas',
      count: periodPaidFines.length,
      iconBg: Colors.primaryBg,
      renderIcon: () => (
        <Icon name="wallet-outline" size={23} color={Colors.primaryDark} />
      ),
    },
  ];

  const sectionTitleMap: Record<DashboardSectionKey, string> = {
    ongoing: `Pemantauan Lab Berlangsung (${ongoingSessions.length})`,
    closed: `Lab & Sesi Sudah Ditutup (${closedSessions.length})`,
    upcoming: `Jadwal Akan Datang (${upcomingSessions.length})`,
    labs: `Database Laboratorium Tersedia (${labStatuses.length})`,
    classes: `Database Kelas Praktikum (${classes.length})`,
    fines: `Riwayat Keuangan Denda (${activeRangeLabel})`,
  };

  const leadOngoing = ongoingSessions[0];

  const renderSectionContent = () => {
    if (activeSection === 'ongoing') {
      if (ongoingSessions.length === 0) {
        return (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Saat ini tidak ada praktikum yang sedang berlangsung sesuai filter aktif.
            </AppText>
          </Card>
        );
      }
      return (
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
      );
    }

    if (activeSection === 'closed') {
      if (closedSessions.length === 0) {
        return (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Belum ada sesi praktikum yang ditutup pada{' '}
              {selectedDateKey
                ? `tanggal ${activeRangeLabel}`
                : `periode ${activeRangeLabel.toLowerCase()}`}
              .
            </AppText>
          </Card>
        );
      }
      return (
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
      );
    }

    if (activeSection === 'upcoming') {
      if (upcomingSessions.length === 0) {
        return (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Tidak ada jadwal mendatang pada{' '}
              {selectedDateKey
                ? `tanggal ${activeRangeLabel}`
                : `periode ${activeRangeLabel.toLowerCase()}`}
              .
            </AppText>
          </Card>
        );
      }
      return (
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
      );
    }

    if (activeSection === 'labs') {
      if (labStatuses.length === 0) {
        return (
          <EmptyState
            title="Tidak Ada Lab Sesuai Filter"
            message="Tidak ditemukan laboratorium yang cocok dengan filter praktikum atau kelas saat ini."
            iconName="business-outline"
          />
        );
      }
      return (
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
                onPress={
                  onSelectLab
                    ? () => {
                        setActiveSection(null);
                        setTimeout(() => onSelectLab(lab), 180);
                      }
                    : undefined
                }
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
      );
    }

    if (activeSection === 'classes') {
      if (classes.length === 0) {
        return (
          <Card variant="flat" padding="md">
            <AppText variant="bodySm" color={Colors.textMuted}>
              Tidak ada kelas yang cocok dengan filter praktikum atau kelas saat ini.
            </AppText>
          </Card>
        );
      }
      return (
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
      );
    }

    if (activeSection === 'fines') {
      return (
        <View style={styles.cardsStack}>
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
                Belum ada pembayaran denda yang lunas pada{' '}
                {selectedDateKey
                  ? `tanggal ${activeRangeLabel}`
                  : `periode ${activeRangeLabel.toLowerCase()}`}
                .
              </AppText>
            </Card>
          ) : (
            periodPaidFines.map((item) => (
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
            ))
          )}
        </View>
      );
    }

    return null;
  };

  return (
    <View style={styles.container}>
      {/* 1. Hero Ringkasan Keberlangsungan Laboratorium (ala Kartu Atas Gentayu) */}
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

<<<<<<< HEAD
      {/* 1-3. Daftar Sesi Berlangsung, Ditutup, & Mendatang (opsional disembunyikan saat memakai modal ringkas) */}
      {!hideInlineSessionLists ? (
        <>
          {/* 1. Pemantauan Langsung: Lab & Sesi Sedang Berlangsung vs Sudah Ditutup */}
          <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Icon name="pulse-outline" size={19} color={Colors.success} />
          <AppText variant="title">
            Pemantauan Lab Berlangsung ({ongoingSessions.length})
=======
      {/* 2. Slot Filter Periode & Search/Dropdown */}
      {controlsSlot}

      {/* 3. Kartu Grid Menu Pemantauan & Database (3x2 ala Gentayu) */}
      <Card variant="default" padding="md" style={styles.menuCard}>
        <View style={styles.menuHeaderRow}>
          <AppText variant="bodySm" weight="bold">
            Menu Pemantauan & Database
          </AppText>
          <AppText variant="caption" color={Colors.textMuted}>
            {activeRangeLabel}
>>>>>>> main
          </AppText>
        </View>

        <View style={styles.menuGrid}>
          {menuTiles.map((tile) => (
            <Pressable
              key={tile.key}
              onPress={() => setActiveSection(tile.key)}
              accessibilityRole="button"
              accessibilityLabel={`${tile.label}, ${tile.count} data`}
              style={({ pressed }) => [
                styles.menuTile,
                pressed && styles.menuTilePressed,
              ]}
            >
              <View style={styles.menuIconAnchor}>
                <View style={[styles.menuIconBox, { backgroundColor: tile.iconBg }]}>
                  {tile.renderIcon()}
                </View>
<<<<<<< HEAD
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
=======
                <View
                  style={[
                    styles.countBadge,
                    tile.count > 0 ? styles.countBadgeActive : styles.countBadgeIdle,
                  ]}
>>>>>>> main
                >
                  <AppText
                    variant="caption"
                    weight="bold"
                    color={tile.count > 0 ? Colors.textWhite : Colors.textSecondary}
                    style={styles.countText}
                  >
                    {tile.count}
                  </AppText>
                </View>
              </View>
              <AppText
                variant="caption"
                weight="semibold"
                color={Colors.text}
                align="center"
                numberOfLines={2}
              >
                {tile.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      </Card>

      {/* 4. Kartu Preview Ringkas Sedang Berlangsung (seperti 'Kelas Mendatang >' Gentayu) */}
      <Card
        variant="flat"
        padding="md"
        onPress={() => setActiveSection('ongoing')}
        style={styles.previewCard}
      >
        <View style={styles.previewHeader}>
          <View style={styles.inlineMeta}>
            <View
              style={[
                styles.liveDot,
                ongoingSessions.length > 0 ? styles.liveDotOn : styles.liveDotOff,
              ]}
            />
            <AppText variant="bodySm" weight="bold">
              Sedang Berlangsung
            </AppText>
          </View>
          <View style={styles.inlineMeta}>
            <AppText variant="caption" weight="semibold" color={Colors.primary}>
              {ongoingSessions.length > 0 ? `Lihat (${ongoingSessions.length})` : 'Detail'}
            </AppText>
            <Icon name="chevron-forward" size={16} color={Colors.primary} />
          </View>
        </View>

        {leadOngoing ? (
          <View style={styles.previewBody}>
            <AppText variant="bodySm" weight="semibold" numberOfLines={1}>
              {leadOngoing.courseName} (Kelas {leadOngoing.classCode})
            </AppText>
            <AppText variant="caption" color={Colors.textSecondary} numberOfLines={1}>
              {leadOngoing.deliveryMode === 'ONLINE' ? 'Daring (Online)' : leadOngoing.room} •{' '}
              {leadOngoing.timeSlot} • Asprak: {leadOngoing.assistantName}
              {ongoingSessions.length > 1
                ? ` • +${ongoingSessions.length - 1} lainnya`
                : ''}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color={Colors.textMuted}>
            Tidak ada sesi praktikum yang sedang berlangsung sesuai filter aktif.
          </AppText>
        )}
      </Card>

      {/* 5. Bottom-Sheet Detail Menu */}
      <Modal
        visible={activeSection !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveSection(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setActiveSection(null)}
          />
          <View
            style={[
              styles.sheetContainer,
              { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.sm },
            ]}
          >
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleCol}>
                <AppText variant="title" weight="bold">
                  {activeSection ? sectionTitleMap[activeSection] : ''}
                </AppText>
                <AppText variant="caption" color={Colors.textMuted}>
                  Periode aktif: {activeRangeLabel}
                </AppText>
              </View>
              <Pressable
                onPress={() => setActiveSection(null)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Tutup detail menu"
                style={styles.closeBtn}
              >
                <Icon name="close" size={18} color={Colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetScrollContent}
            >
              {renderSectionContent()}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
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
  menuCard: {
    gap: Spacing.sm + 2,
  },
  menuHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  menuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.md,
  },
  menuTile: {
    width: '31%',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
  },
  menuTilePressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }],
  },
  menuIconAnchor: {
    position: 'relative',
  },
  menuIconBox: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    position: 'absolute',
    top: -5,
    right: -8,
    minWidth: 22,
    height: 20,
    borderRadius: Radius.full,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.surface,
  },
  countBadgeActive: {
    backgroundColor: Colors.primary,
  },
  countBadgeIdle: {
    backgroundColor: Colors.surfaceMuted,
  },
  countText: {
    fontSize: 10,
  },
  previewCard: {
    gap: Spacing.xs + 2,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  previewBody: {
    gap: 2,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  liveDotOn: {
    backgroundColor: Colors.success,
  },
  liveDotOff: {
    backgroundColor: Colors.textLight,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  sheetContainer: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    maxHeight: '84%',
    gap: Spacing.sm,
    ...Shadows.lg,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
    alignSelf: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetTitleCol: {
    flex: 1,
    gap: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScrollContent: {
    paddingBottom: Spacing.lg,
    gap: Spacing.sm,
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
