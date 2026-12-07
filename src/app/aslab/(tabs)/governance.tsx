import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { FeedbackModal, FeedbackType } from '@/components/ui/FeedbackModal';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import {
  approveAssistantAccount,
  rejectAssistantAccount,
  reviewSessionRequest,
  subscribePendingAssistants,
  subscribeSessionRequests,
} from '@/services/admin';
import { AuthUser } from '@/services/auth';
import { useCurrentUser } from '@/store/hooks';
import { SessionChangeRequest } from '@/types/attendance';
import { formatDateIndonesian } from '@/utils/formatTime';

type GovernanceSection = 'REQUESTS' | 'APPROVALS';
type RequestFilterType = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

export default function AslabGovernanceScreen() {
  const { currentUser } = useCurrentUser();
  const [section, setSection] = useState<GovernanceSection>('REQUESTS');

  // State Perubahan Sesi
  const [requests, setRequests] = useState<SessionChangeRequest[]>([]);
  const [filter, setFilter] = useState<RequestFilterType>('PENDING');
  const [selectedReq, setSelectedReq] = useState<SessionChangeRequest | null>(null);
  const [decisionAction, setDecisionAction] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [aslabNote, setAslabNote] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  // State Verifikasi Akun Asprak
  const [pendingAssistants, setPendingAssistants] = useState<AuthUser[]>([]);
  const [submittingUserId, setSubmittingUserId] = useState<string | null>(null);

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
    const unsubReqs = subscribeSessionRequests((list) => setRequests(list));
    const unsubUsers = subscribePendingAssistants((list) => setPendingAssistants(list));
    return () => {
      unsubReqs();
      unsubUsers();
    };
  }, []);

  const pendingReqCount = requests.filter((r) => r.status === 'PENDING').length;
  const filteredRequests = requests.filter((r) => {
    if (filter === 'ALL') return true;
    return r.status === filter;
  });

  const handleOpenDecision = (
    req: SessionChangeRequest,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    setSelectedReq(req);
    setDecisionAction(decision);
    setAslabNote('');
  };

  const handleConfirmDecision = async () => {
    if (!selectedReq || !decisionAction) return;

    setSubmittingReq(true);
    try {
      await reviewSessionRequest(
        selectedReq.id,
        decisionAction,
        currentUser.name || 'Aslab',
        aslabNote
      );

      setFeedback({
        visible: true,
        type: 'success',
        title:
          decisionAction === 'APPROVED'
            ? 'Permohonan Disetujui'
            : 'Permohonan Ditolak',
        message: `Permintaan ${
          selectedReq.type === 'DELETE' ? 'penghapusan' : 'reschedule'
        } sesi ${selectedReq.courseName} (${selectedReq.classCode}) telah diproses oleh Aslab.`,
      });
      setSelectedReq(null);
      setDecisionAction(null);
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Memproses',
        message: err?.message || 'Terjadi kesalahan sistem.',
      });
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleApproveAccount = async (user: AuthUser) => {
    setSubmittingUserId(user.uid);
    try {
      await approveAssistantAccount(user.uid, currentUser.name || 'Aslab');
      setFeedback({
        visible: true,
        type: 'success',
        title: 'Akun Asisten Disetujui',
        message: `Akun asisten ${user.name} (${user.identifier}) telah aktif dan dapat masuk ke sistem.`,
      });
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Menyetujui',
        message: err?.message || 'Terjadi kesalahan sistem.',
      });
    } finally {
      setSubmittingUserId(null);
    }
  };

  const handleRejectAccount = async (user: AuthUser) => {
    setSubmittingUserId(user.uid);
    try {
      await rejectAssistantAccount(user.uid);
      setFeedback({
        visible: true,
        type: 'info',
        title: 'Akun Asisten Ditolak',
        message: `Permohonan pendaftaran asisten ${user.name} telah ditolak.`,
      });
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Menolak',
        message: err?.message || 'Terjadi kesalahan sistem.',
      });
    } finally {
      setSubmittingUserId(null);
    }
  };

  return (
    <Screen scroll withBottomNavPadding contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <AppText variant="caption" color={Colors.primary} weight="bold">
          OTORISASI & VERIFIKASI ASLAB
        </AppText>
        <AppText variant="h1" style={styles.title}>
          Otorisasi Sistem Lab
        </AppText>
        <AppText variant="bodySm" color={Colors.textSecondary}>
          Tinjau permohonan perubahan/hapus sesi praktikum serta verifikasi pendaftaran akun Asprak baru.
        </AppText>
      </View>

      {/* Switcher: Perubahan Sesi vs Verifikasi Akun */}
      <View style={styles.sectionSwitchRow}>
        <Pressable
          onPress={() => setSection('REQUESTS')}
          style={[
            styles.switchBtn,
            section === 'REQUESTS' && styles.switchBtnActive,
          ]}
        >
          <Icon
            name="calendar-outline"
            size={16}
            color={section === 'REQUESTS' ? Colors.textWhite : Colors.textSecondary}
          />
          <AppText
            variant="caption"
            weight="bold"
            color={section === 'REQUESTS' ? Colors.textWhite : Colors.textSecondary}
          >
            Perubahan Sesi ({pendingReqCount})
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => setSection('APPROVALS')}
          style={[
            styles.switchBtn,
            section === 'APPROVALS' && styles.switchBtnActive,
          ]}
        >
          <Icon
            name="shield-checkmark-outline"
            size={16}
            color={section === 'APPROVALS' ? Colors.textWhite : Colors.textSecondary}
          />
          <AppText
            variant="caption"
            weight="bold"
            color={section === 'APPROVALS' ? Colors.textWhite : Colors.textSecondary}
          >
            Verifikasi Akun ({pendingAssistants.length})
          </AppText>
        </Pressable>
      </View>

      {section === 'REQUESTS' ? (
        <>
          {/* Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {(
              [
                { key: 'PENDING', label: 'Menunggu' },
                { key: 'APPROVED', label: 'Disetujui' },
                { key: 'REJECTED', label: 'Ditolak' },
                { key: 'ALL', label: 'Semua' },
              ] as const
            ).map((item) => {
              const isActive = filter === item.key;
              return (
                <Pressable
                  key={item.key}
                  style={[styles.filterChip, isActive && styles.filterChipActive]}
                  onPress={() => setFilter(item.key)}
                >
                  <AppText
                    variant="caption"
                    weight={isActive ? 'semibold' : 'regular'}
                    color={isActive ? Colors.textWhite : Colors.textSecondary}
                  >
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          {filteredRequests.length === 0 ? (
            <EmptyState
              title="Tidak Ada Permohonan"
              message={
                filter === 'PENDING'
                  ? 'Tidak ada permohonan perubahan sesi yang sedang menunggu persetujuan Aslab.'
                  : 'Tidak ada data permohonan untuk filter ini.'
              }
              iconName="document-text-outline"
            />
          ) : (
            <View style={styles.stack}>
              {filteredRequests.map((req) => {
                const isDelete = req.type === 'DELETE';
                const isPending = req.status === 'PENDING';

                return (
                  <Card key={req.id} variant="default" padding="md" style={styles.itemCard}>
                    <View style={styles.cardHeader}>
                      <Badge
                        label={isDelete ? 'Hapus Sesi' : 'Reschedule'}
                        variant={isDelete ? 'danger' : 'waiting'}
                        size="sm"
                      />
                      <Badge
                        label={
                          req.status === 'PENDING'
                            ? 'Menunggu'
                            : req.status === 'APPROVED'
                            ? 'Disetujui'
                            : 'Ditolak'
                        }
                        variant={
                          req.status === 'PENDING'
                            ? 'waiting'
                            : req.status === 'APPROVED'
                            ? 'open'
                            : 'closed'
                        }
                        size="sm"
                        showDot
                      />
                    </View>

                    <AppText variant="title" weight="bold">
                      {req.courseName} ({req.classCode})
                    </AppText>

                    <AppText variant="caption" color={Colors.textMuted}>
                      Diajukan oleh:{' '}
                      <AppText variant="caption" weight="semibold">
                        {req.requestedByName}
                      </AppText>
                    </AppText>

                    <View style={styles.reasonBox}>
                      <AppText variant="caption" weight="semibold" color={Colors.textSecondary}>
                        Alasan Asprak:
                      </AppText>
                      <AppText variant="bodySm" color={Colors.text}>
                        {`"${req.reason}"`}
                      </AppText>
                    </View>

                    {!isDelete && (req.newTimeSlot || req.newRoom || req.newDate) ? (
                      <View style={styles.rescheduleDetailBox}>
                        <AppText variant="caption" weight="semibold" color={Colors.primaryDark}>
                          Rincian Perubahan yang Diajukan:
                        </AppText>
                        {[
                          req.newDate
                            ? {
                                icon: 'calendar' as const,
                                text: `Tanggal Baru: ${formatDateIndonesian(req.newDate)}`,
                              }
                            : null,
                          req.newTimeSlot
                            ? { icon: 'clock' as const, text: `Jam Baru: ${req.newTimeSlot}` }
                            : null,
                          req.newRoom
                            ? { icon: 'location' as const, text: `Ruangan Baru: ${req.newRoom}` }
                            : null,
                        ].map((item) =>
                          item ? (
                            <View key={item.icon} style={styles.rescheduleDetailRow}>
                              <BoxIcon name={item.icon} size={14} color={Colors.primaryDark} />
                              <AppText variant="caption" color={Colors.textSecondary}>
                                {item.text}
                              </AppText>
                            </View>
                          ) : null
                        )}
                      </View>
                    ) : null}

                    {isPending ? (
                      <View style={styles.actionRow}>
                        <CustomButton
                          title="Tolak"
                          variant="outline"
                          size="sm"
                          fullWidth={false}
                          style={styles.actionBtn}
                          onPress={() => handleOpenDecision(req, 'REJECTED')}
                        />
                        <CustomButton
                          title="Setujui"
                          variant={isDelete ? 'danger' : 'primary'}
                          size="sm"
                          fullWidth={false}
                          style={styles.actionBtn}
                          onPress={() => handleOpenDecision(req, 'APPROVED')}
                        />
                      </View>
                    ) : req.adminNote ? (
                      <AppText variant="caption" color={Colors.textMuted}>
                        Catatan Aslab ({req.reviewedBy || 'Aslab'}): {req.adminNote}
                      </AppText>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          )}
        </>
      ) : (
        <>
          <View style={styles.countRow}>
            <AppText variant="title">Permohonan Akun Asprak Menunggu</AppText>
            <Badge
              label={`${pendingAssistants.length} Akun`}
              variant={pendingAssistants.length > 0 ? 'waiting' : 'closed'}
              size="sm"
              showDot={pendingAssistants.length > 0}
            />
          </View>

          {pendingAssistants.length === 0 ? (
            <EmptyState
              title="Tidak Ada Akun Menunggu"
              message="Seluruh pendaftaran akun asisten baru telah diverifikasi oleh Aslab."
              iconName="checkmark-done-circle-outline"
            />
          ) : (
            <View style={styles.stack}>
              {pendingAssistants.map((user) => {
                const isLoading = submittingUserId === user.uid;
                return (
                  <Card key={user.uid} variant="default" padding="md" style={styles.itemCard}>
                    <View style={styles.userCardTop}>
                      <View style={styles.avatarBox}>
                        <Icon name="person" size={24} color={Colors.primary} />
                      </View>
                      <View style={styles.userInfoCol}>
                        <AppText variant="body" weight="bold" numberOfLines={1}>
                          {user.name}
                        </AppText>
                        <AppText variant="caption" color={Colors.textMuted} numberOfLines={1}>
                          {user.email}
                        </AppText>
                        <View style={styles.codeBadge}>
                          <Icon name="school" size={12} color={Colors.primaryDark} />
                          <AppText variant="caption" weight="semibold" color={Colors.primaryDark}>
                            Alokasi Kode: {user.identifier}
                          </AppText>
                        </View>
                      </View>
                    </View>

                    <View style={styles.actionRow}>
                      <CustomButton
                        title="Tolak"
                        variant="outline"
                        size="sm"
                        fullWidth={false}
                        disabled={isLoading}
                        style={styles.actionBtn}
                        onPress={() => handleRejectAccount(user)}
                      />
                      <CustomButton
                        title="Setujui"
                        variant="primary"
                        size="sm"
                        fullWidth={false}
                        loading={isLoading}
                        style={styles.actionBtn}
                        onPress={() => handleApproveAccount(user)}
                      />
                    </View>
                  </Card>
                );
              })}
            </View>
          )}
        </>
      )}

      {/* Modal Keputusan Perubahan Sesi */}
      <Modal
        visible={Boolean(selectedReq && decisionAction)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedReq(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setSelectedReq(null)}
          />
          <View style={styles.modalSheet}>
            <AppText variant="title" weight="bold">
              {decisionAction === 'APPROVED'
                ? 'Setujui Permohonan?'
                : 'Tolak Permohonan?'}
            </AppText>
            <AppText variant="bodySm" color={Colors.textSecondary}>
              {selectedReq?.type === 'DELETE' ? 'Penghapusan sesi' : 'Reschedule sesi'}{' '}
              {selectedReq?.courseName} ({selectedReq?.classCode})
            </AppText>

            <TextInput
              value={aslabNote}
              onChangeText={setAslabNote}
              placeholder="Catatan keputusan Aslab (opsional)..."
              placeholderTextColor={Colors.textLight}
              multiline
              numberOfLines={3}
              style={styles.modalInput}
            />

            <View style={styles.actionRow}>
              <CustomButton
                title="Batal"
                variant="outline"
                size="md"
                fullWidth={false}
                style={styles.actionBtn}
                onPress={() => setSelectedReq(null)}
              />
              <CustomButton
                title={decisionAction === 'APPROVED' ? 'Ya, Setujui' : 'Ya, Tolak'}
                variant={decisionAction === 'APPROVED' ? 'primary' : 'danger'}
                size="md"
                fullWidth={false}
                loading={submittingReq}
                style={styles.actionBtn}
                onPress={handleConfirmDecision}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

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
  sectionSwitchRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  switchBtn: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.xs,
  },
  switchBtnActive: {
    backgroundColor: Colors.primary,
  },
  filterRow: {
    gap: Spacing.xs,
  },
  filterChip: {
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  stack: {
    gap: Spacing.sm,
  },
  itemCard: {
    gap: Spacing.xs + 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reasonBox: {
    backgroundColor: Colors.surfaceSecondary,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    gap: 2,
  },
  rescheduleDetailBox: {
    backgroundColor: Colors.primaryBg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    gap: 4,
  },
  rescheduleDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  actionBtn: {
    flex: 1,
  },
  countRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  userCardTop: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'center',
  },
  avatarBox: {
    width: 46,
    height: 46,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInfoCol: {
    flex: 1,
    gap: 2,
  },
  codeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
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
    backgroundColor: Colors.midnightBorder,
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.md,
    ...Shadows.lg,
  },
  modalInput: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
    minHeight: 88,
    textAlignVertical: 'top',
    color: Colors.text,
    fontSize: Typography.md,
  },
});
