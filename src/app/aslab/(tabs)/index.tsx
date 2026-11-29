import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { FeedbackModal } from '@/components/ui/FeedbackModal';
import { LiveClock } from '@/components/ui/LiveClock';
import { Screen } from '@/components/ui/Screen';
import { Colors, Spacing } from '@/constants/theme';
import { LabConfigModal } from '@/features/labs/components/LabConfigModal';
import { LabDashboardStats } from '@/features/labs/components/LabDashboardStats';
import { LabPeriodFilter } from '@/features/labs/components/LabPeriodFilter';
import { AuthUser, subscribeAllUsers } from '@/services/auth';
import {
  DashboardPeriod,
  LabFinancialRecord,
  subscribeLabs,
  subscribePaidFinesAndPayments,
} from '@/services/labs';
import { subscribeAllSessions } from '@/services/sessions';
import { useCurrentUser } from '@/store/hooks';
import { PracticalSession } from '@/types/attendance';
import { LabLocation } from '@/types/lab';

export default function AslabDashboardScreen() {
  const { currentUser } = useCurrentUser();
  const [period, setPeriod] = useState<DashboardPeriod>('week');
  const [labs, setLabs] = useState<LabLocation[]>([]);
  const [sessions, setSessions] = useState<PracticalSession[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [paidFines, setPaidFines] = useState<LabFinancialRecord[]>([]);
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

  useEffect(() => {
    const unsubLabs = subscribeLabs((list) => setLabs(list));
    const unsubSessions = subscribeAllSessions((list) => setSessions(list));
    const unsubUsers = subscribeAllUsers((list) => setUsers(list));
    const unsubFines = subscribePaidFinesAndPayments((list) => setPaidFines(list));

    return () => {
      unsubLabs();
      unsubSessions();
      unsubUsers();
      unsubFines();
    };
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 350);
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
        <AppText variant="caption" color={Colors.primary} weight="bold">
          PORTAL ASISTEN LABORATORIUM (ASLAB)
        </AppText>
        <AppText variant="h1" style={styles.title}>
          Dashboard Laboratorium
        </AppText>
        <AppText variant="bodySm" color={Colors.textSecondary}>
          Pantau status keberlangsungan lab, jadwal, riwayat kegiatan, dan keuangan denda secara real-time.
        </AppText>
      </View>

      <LiveClock variant="light" />

      <LabPeriodFilter
        value={period}
        onChange={setPeriod}
        style={styles.filterBar}
      />

      <LabDashboardStats
        labs={labs}
        sessions={sessions}
        users={users}
        paidFines={paidFines}
        period={period}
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
            message: `${saved.name} (${saved.courseName || '-'}) berhasil diperbarui di Cloud Firestore.`,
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
  title: {
    marginTop: 2,
  },
  filterBar: {
    marginBottom: Spacing.xxs,
  },
});
