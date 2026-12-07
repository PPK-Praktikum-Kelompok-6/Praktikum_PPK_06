import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { FeedbackModal, FeedbackType } from '@/components/ui/FeedbackModal';
import { Screen } from '@/components/ui/Screen';
import { Colors, Spacing } from '@/constants/theme';
import { MemberTransferCard } from '@/features/labs/components/MemberTransferCard';
import { subscribeAllClasses } from '@/services/admin';
import { AuthUser, subscribeAllUsers } from '@/services/auth';
import { subscribeLabs } from '@/services/labs';
import { useCurrentUser } from '@/store/hooks';
import { PracticalClass } from '@/types/attendance';
import { LabLocation } from '@/types/lab';

export default function AslabMemberTransferScreen() {
  const { currentUser } = useCurrentUser();
  const [classes, setClasses] = useState<PracticalClass[]>([]);
  const [labs, setLabs] = useState<LabLocation[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    type: FeedbackType;
    title: string;
    message: string;
  }>({
    visible: false,
    type: 'info',
    title: '',
    message: '',
  });

  useEffect(() => {
    const unsubClasses = subscribeAllClasses((list) => setClasses(list));
    const unsubLabs = subscribeLabs((list) => setLabs(list));
    const unsubUsers = subscribeAllUsers((list) => setUsers(list));
    return () => {
      unsubClasses();
      unsubLabs();
      unsubUsers();
    };
  }, []);

  return (
    <Screen scroll withBottomNavPadding contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <AppText variant="caption" color={Colors.primary} weight="bold">
          DISTRIBUSI ANGGOTA KELAS & LAB
        </AppText>
        <AppText variant="h1" style={styles.title}>
          Perpindahan Anggota
        </AppText>
        <AppText variant="bodySm" color={Colors.textSecondary}>
          Pindahkan praktikan maupun aslab/asprak antar kelas praktikum dengan tujuan ruangan lab yang jelas, tanpa mengubah jadwal sesi.
        </AppText>
      </View>

      <MemberTransferCard
        classes={classes}
        labs={labs}
        users={users}
        currentUserName={currentUser.name}
        onTransferComplete={(message) =>
          setFeedback({
            visible: true,
            type: 'success',
            title: 'Perpindahan Berhasil',
            message,
          })
        }
        onTransferError={(message) =>
          setFeedback({
            visible: true,
            type: 'error',
            title: 'Gagal Memindahkan Anggota',
            message,
          })
        }
      />

      <FeedbackModal
        visible={feedback.visible}
        type={feedback.type}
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
});
