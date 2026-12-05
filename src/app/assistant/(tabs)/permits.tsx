import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { FeedbackModal } from '@/components/ui/FeedbackModal';
import { Screen } from '@/components/ui/Screen';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { PermitReviewCard } from '@/features/permits/components/PermitReviewCard';
import { subscribeAllClasses } from '@/services/admin';
import {
  getIncomingPermitsSync,
  reviewPermit,
  subscribeIncomingPermits,
} from '@/services/permits';
import { PracticalClass, subscribeAssistantSessions } from '@/services/sessions';
import { useCurrentUser, useSessions } from '@/store/hooks';
import { PracticalSession } from '@/types/attendance';
import { PermitRequest } from '@/types/permit';

export default function AssistantPermitsScreen() {
  const { currentUser } = useCurrentUser();
  const { sessions } = useSessions();
  const [permits, setPermits] = useState<PermitRequest[]>(() =>
    getIncomingPermitsSync()
  );
  const [assignedClasses, setAssignedClasses] = useState<PracticalClass[]>([]);
  const [firestoreSessions, setFirestoreSessions] = useState<PracticalSession[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<{
    permit: PermitRequest;
    decision: 'APPROVED' | 'REJECTED';
    note?: string;
  } | null>(null);

  // Feedback Modal
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    type: 'success' | 'error' | 'warning' | 'info';
    title: string;
    message: string;
  }>({
    visible: false,
    type: 'info',
    title: '',
    message: '',
  });

  useEffect(() => {
    // Sinkronisasi otomatis data permohonan izin masuk dari Firestore
    const unsubscribe = subscribeIncomingPermits((loaded) => {
      setPermits(loaded);
    });
    return unsubscribe;
  }, []);

  // Sinkronisasi kelas & sesi tanggung jawab Asprak agar izin terfilter sesuai scope RBAC (QC-ASP-01 / SRS-S4-03)
  useEffect(() => {
    if (!currentUser.id || currentUser.role !== 'ASSISTANT') return;

    const unsubSessions = subscribeAssistantSessions(
      currentUser.id,
      (loaded) => {
        setFirestoreSessions(loaded);
      },
      currentUser.name
    );

    const unsubClasses = subscribeAllClasses((classList) => {
      const firstName = (currentUser.name || '').toLowerCase().split(' ')[0];
      const myCls = classList.filter((c) => {
        const ids = c.assistantIds || (c.assistantId ? [c.assistantId] : []);
        const names = c.assistantNames || (c.assistantName ? [c.assistantName] : []);
        return (
          ids.includes(currentUser.id) ||
          (Boolean(firstName) && names.some((n) => n.toLowerCase().includes(firstName)))
        );
      });
      setAssignedClasses(myCls);
    });

    return () => {
      unsubSessions();
      unsubClasses();
    };
  }, [currentUser.id, currentUser.name, currentUser.role]);

  const scopedPermits = useMemo(() => {
    const myClassIds = new Set(assignedClasses.map((c) => c.id));
    const myClassCodes = new Set(
      assignedClasses.map((c) => c.classCode.trim().toUpperCase())
    );
    const firstName = (currentUser.name || '').toLowerCase().split(' ')[0];
    const sourceSessions = firestoreSessions.length > 0 ? firestoreSessions : sessions;

    const mySessionIds = new Set(
      sourceSessions
        .filter((s) => {
          const isDirectOwner =
            s.assistantId === currentUser.id ||
            (Boolean(firstName) &&
              (s.assistantName || '').toLowerCase().includes(firstName));
          const isCoAssistantClass =
            (s.classId && myClassIds.has(s.classId)) ||
            myClassCodes.has((s.classCode || '').trim().toUpperCase());
          return isDirectOwner || isCoAssistantClass;
        })
        .map((s) => s.id)
    );

    return permits.filter((p) => {
      if (mySessionIds.has(p.sessionId)) return true;
      if (p.classId && myClassIds.has(p.classId)) return true;
      if (p.classCode && myClassCodes.has(p.classCode.trim().toUpperCase())) return true;
      return false;
    });
  }, [assignedClasses, currentUser.id, currentUser.name, firestoreSessions, permits, sessions]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setPermits(getIncomingPermitsSync());
    setTimeout(() => {
      setRefreshing(false);
    }, 300);
  };

  const handleReview = async (
    permitId: string,
    decision: 'APPROVED' | 'REJECTED',
    note?: string
  ) => {
    const target = scopedPermits.find((p) => p.id === permitId);
    if (!target) return;
    setPendingDecision({ permit: target, decision, note });
  };

  const handleConfirmReview = async () => {
    if (!pendingDecision) return;
    const { permit, decision, note } = pendingDecision;
    setPendingDecision(null);
    setLoadingId(permit.id);
    try {
      const result = await reviewPermit(
        permit.id,
        decision,
        currentUser.name || 'Asisten Praktikum',
        note
      );

      if (result.success) {
        setFeedback({
          visible: true,
          type: decision === 'APPROVED' ? 'success' : 'info',
          title: decision === 'APPROVED' ? 'Izin Disetujui' : 'Izin Ditolak',
          message: result.message,
        });
        setPermits(getIncomingPermitsSync());
      } else {
        setFeedback({
          visible: true,
          type: 'warning',
          title: 'Gagal Meninjau Izin',
          message: result.message,
        });
      }
    } catch (err: unknown) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Kesalahan Sistem',
        message: err instanceof Error ? err.message : 'Terjadi kegagalan saat memperbarui izin.',
      });
    } finally {
      setLoadingId(null);
    }
  };

  const pendingCount = scopedPermits.filter((p) => p.status === 'PENDING').length;

  return (
    <Screen
      scroll
      withBottomNavPadding
      refreshing={refreshing}
      onRefresh={handleRefresh}
    >
      {/* Header */}
      <View style={styles.header}>
        <AppText variant="caption" color={Colors.textMuted} weight="semibold">
          PENINJAUAN IZIN
        </AppText>
        <AppText variant="h1" weight="bold">
          Verifikasi Izin Praktikan
        </AppText>
        <AppText variant="bodySm" color={Colors.textSecondary}>
          Tinjau alasan ketidakhadiran praktikan di kelas Anda dengan bantuan klasifikasi AI
        </AppText>

        {/* Quick Counter */}
        <View style={styles.counterRow}>
          <View style={styles.counterBox}>
            <AppText variant="caption" color={Colors.textSecondary}>
              Menunggu Review:
            </AppText>
            <AppText
              variant="title"
              weight="bold"
              color={pendingCount > 0 ? Colors.warning : Colors.text}
            >
              {pendingCount}
            </AppText>
          </View>
          <View style={styles.counterBox}>
            <AppText variant="caption" color={Colors.textSecondary}>
              Total Izin Kelas Saya:
            </AppText>
            <AppText variant="title" weight="bold">
              {scopedPermits.length}
            </AppText>
          </View>
        </View>
      </View>

      {/* Daftar Kartu Izin */}
      <View style={styles.listSection}>
        {scopedPermits.length === 0 ? (
          <EmptyState
            title="Tidak Ada Izin Masuk"
            message="Belum ada permohonan izin praktikan untuk kelas tanggung jawab Anda."
            iconName="file-tray-outline"
          />
        ) : (
          scopedPermits.map((item) => (
            <PermitReviewCard
              key={item.id}
              permit={item}
              onReview={handleReview}
              isLoading={loadingId === item.id}
            />
          ))
        )}
      </View>

      {/* Modal Konfirmasi Eksplisit Sebelum Keputusan Permanen Izin */}
      <FeedbackModal
        visible={pendingDecision !== null}
        type={pendingDecision?.decision === 'APPROVED' ? 'info' : 'warning'}
        title={
          pendingDecision?.decision === 'APPROVED'
            ? 'Setujui Permohonan Izin?'
            : 'Tolak Permohonan Izin?'
        }
        message={
          pendingDecision
            ? pendingDecision.decision === 'APPROVED'
              ? `Izin ${pendingDecision.permit.studentName} (${pendingDecision.permit.courseName}${pendingDecision.permit.classCode ? ` • Kelas ${pendingDecision.permit.classCode}` : ''}) akan disetujui. Status tercatat sebagai Tidak Hadir dengan Izin (EXCUSED_ABSENCE), denda keterlambatan dibebaskan (WAIVED), dan notifikasi dikirim ke praktikan.${pendingDecision.note?.trim() ? `\n\nCatatan: "${pendingDecision.note.trim()}"` : ''}`
              : `Permohonan izin ${pendingDecision.permit.studentName} (${pendingDecision.permit.courseName}${pendingDecision.permit.classCode ? ` • Kelas ${pendingDecision.permit.classCode}` : ''}) akan ditolak dan notifikasi dikirim ke praktikan.${pendingDecision.note?.trim() ? `\n\nCatatan: "${pendingDecision.note.trim()}"` : ''}`
            : ''
        }
        primaryLabel={
          pendingDecision?.decision === 'APPROVED'
            ? 'Ya, Setujui Izin'
            : 'Ya, Tolak Izin'
        }
        secondaryLabel="Batal"
        onPrimary={() => void handleConfirmReview()}
        onSecondary={() => setPendingDecision(null)}
        onClose={() => setPendingDecision(null)}
      />

      {/* Feedback Modal (SRS-UI-01) */}
      <FeedbackModal
        visible={feedback.visible}
        type={feedback.type}
        title={feedback.title}
        message={feedback.message}
        onPrimary={() => setFeedback((prev) => ({ ...prev, visible: false }))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: Spacing.md,
    paddingTop: Spacing.xs,
    gap: Spacing.xs,
  },
  counterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  counterBox: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    gap: Spacing.xxs,
  },
  listSection: {
    gap: Spacing.sm,
  },
});
