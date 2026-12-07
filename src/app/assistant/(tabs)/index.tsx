import { Href, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { FeedbackModal, FeedbackType } from '@/components/ui/FeedbackModal';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { LiveClock } from '@/components/ui/LiveClock';
import { Screen } from '@/components/ui/Screen';
import { SearchablePicker } from '@/components/ui/SearchablePicker';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { CreateSessionModal } from '@/features/sessions/components/CreateSessionModal';
import { SessionCalendarModal } from '@/features/sessions/components/SessionCalendarModal';
import { SessionCard } from '@/features/sessions/components/SessionCard';
import { StatusBadge } from '@/features/sessions/components/StatusBadge';
import { subscribeAllClasses } from '@/services/admin';
import {
  createSession,
  PracticalClass,
  subscribeAssistantSessions,
} from '@/services/sessions';
import { useCurrentUser, useSessions } from '@/store/hooks';
import { isSessionMissed } from '@/store/rules';
import {
  CreateSessionInput,
  PracticalSession,
} from '@/types/attendance';
import { formatDateIndonesian } from '@/utils/formatTime';

export default function AssistantScheduleRoute() {
  const { currentUser } = useCurrentUser();
  const { sessions, addSession } = useSessions();
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [selectedClassTab, setSelectedClassTab] = useState<string>('ALL');
  const [firestoreSessions, setFirestoreSessions] = useState<PracticalSession[]>([]);
  const [assignedClasses, setAssignedClasses] = useState<PracticalClass[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [classesExpanded, setClassesExpanded] = useState(false);

  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [feedbackState, setFeedbackState] = useState<{
    visible: boolean;
    type: FeedbackType;
    title: string;
    message: string;
  }>({
    visible: false,
    type: 'success',
    title: '',
    message: '',
  });

  // Berlangganan real-time jadwal sesi & kelas yang menjadi tanggung jawab Asprak (SRS-S4-03)
  useEffect(() => {
    if (!currentUser.id || currentUser.role !== 'ASSISTANT') return;

    const unsubSessions = subscribeAssistantSessions(
      currentUser.id,
      (records) => {
        setFirestoreSessions(records);
      },
      currentUser.name
    );

    const unsubClasses = subscribeAllClasses((classList) => {
      const firstName = (currentUser.name || '')
        .toLowerCase()
        .split(' ')[0];
      const myCls = classList.filter((c) => {
        const ids = c.assistantIds || (c.assistantId ? [c.assistantId] : []);
        const names =
          c.assistantNames || (c.assistantName ? [c.assistantName] : []);
        const matchId = ids.includes(currentUser.id);
        const matchName =
          Boolean(firstName) &&
          names.some((n) => n.toLowerCase().includes(firstName));
        return matchId || matchName;
      });
      setAssignedClasses(myCls);
    });

    return () => {
      unsubSessions();
      unsubClasses();
    };
  }, [currentUser.id, currentUser.name, currentUser.role]);

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 350);
  };

  const handleCreateSession = async (input: CreateSessionInput) => {
    try {
      const finalClassCode = (
        input.classCode ||
        (selectedClassTab !== 'ALL' ? selectedClassTab : 'A1')
      )
        .trim()
        .toUpperCase();
      const matchedClass = assignedClasses.find(
        (c) =>
          c.id === input.classId ||
          (c.classCode.toUpperCase() === finalClassCode &&
            (c.courseName || '').toLowerCase() ===
              input.courseName.trim().toLowerCase()) ||
          c.classCode.toUpperCase() === finalClassCode
      );
      const finalDate =
        input.date?.trim() || new Date().toISOString().split('T')[0];
      const finalDeliveryMode = input.deliveryMode || 'OFFLINE';
      const finalRoom =
        finalDeliveryMode === 'ONLINE'
          ? input.room?.trim() || 'Daring (Google Meet / Zoom)'
          : input.room.trim();

      const assistantDisplayNames =
        matchedClass?.assistantNames && matchedClass.assistantNames.length > 0
          ? matchedClass.assistantNames.join(', ')
          : currentUser.name;

      const newSessionData: Omit<PracticalSession, 'id'> = {
        classId: matchedClass?.id || input.classId,
        courseName: input.courseName.trim(),
        classCode: finalClassCode,
        room: finalRoom,
        timeSlot: `${input.startTime.trim()} - ${input.endTime.trim()} WIB`,
        date: finalDate,
        status: 'NOT_STARTED',
        assistantId: currentUser.id,
        assistantName: assistantDisplayNames,
        totalStudents:
          input.totalStudents ??
          (matchedClass?.studentIds?.length
            ? Math.max(matchedClass.studentIds.length, 25)
            : 30),
        deliveryMode: finalDeliveryMode,
        meetingLink: input.meetingLink?.trim() || undefined,
        description: input.description?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };

      await createSession(newSessionData);

      addSession({
        ...input,
        classId: matchedClass?.id || input.classId,
        classCode: finalClassCode,
        room: finalRoom,
        date: finalDate,
      });

      setFeedbackState({
        visible: true,
        type: 'success',
        title: 'Praktikum Ditambahkan!',
        message: `Sesi ${input.courseName} (Kelas ${finalClassCode}) berhasil dijadwalkan untuk ${finalDate} di ${finalRoom}.`,
      });
      return { success: true, message: 'Berhasil' };
    } catch (err: any) {
      const msg = err?.message || 'Gagal menyimpan sesi ke Cloud Firestore.';
      setFeedbackState({
        visible: true,
        type: 'error',
        title: 'Gagal Menambah Sesi',
        message: msg,
      });
      return { success: false, message: msg };
    }
  };

  if (currentUser.role !== 'ASSISTANT') {
    return (
      <Screen withBottomNavPadding>
        <EmptyState
          title="Akses Ditolak"
          message="Halaman ini khusus untuk Asisten Praktikum (Asprak). Anda tidak memiliki izin mengakses tampilan ini."
          iconName="lock-closed-outline"
          actionLabel="Kembali"
          onAction={() => router.replace('/' as Href)}
        />
      </Screen>
    );
  }

  const myClassCodes = assignedClasses.map((c) => c.classCode.toUpperCase());
  const myClassIds = assignedClasses.map((c) => c.id);

  // Filter ketat hanya untuk kelas & sesi tanggung jawab Asprak (SRS-S4-03)
  const allCandidateSessions =
    firestoreSessions.length > 0 ? firestoreSessions : sessions;

  const sourceSessions = allCandidateSessions.filter((s) => {
    const isDirectOwner =
      s.assistantId === currentUser.id ||
      (s.assistantName || '')
        .toLowerCase()
        .includes((currentUser.name || '').toLowerCase().split(' ')[0]);
    const isCoAssistantClass =
      (s.classId && myClassIds.includes(s.classId)) ||
      myClassCodes.includes((s.classCode || '').toUpperCase());
    return isDirectOwner || isCoAssistantClass;
  });

  const classTabOptions: string[] = Array.from(
    new Set([
      ...assignedClasses.map((c) => c.classCode),
      ...sourceSessions.map((s) => s.classCode).filter(Boolean),
    ])
  ).sort();

  const classFilteredSessions = sourceSessions.filter((s) => {
    if (selectedClassTab === 'ALL') return true;
    return (s.classCode || '').toUpperCase() === selectedClassTab.toUpperCase();
  });

  const activeSession = classFilteredSessions.find((s) => s.status === 'OPEN');
  const upcomingSpotlight = classFilteredSessions
    .filter(
      (s) =>
        s.status === 'NOT_STARTED' &&
        !isSessionMissed(s) &&
        s.id !== activeSession?.id
    )
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    .slice(0, 3);

  const displayedClasses = classesExpanded
    ? assignedClasses
    : assignedClasses.slice(0, 2);

  const handleOpenDetail = (sessionId: string) => {
    router.push(`/assistant/session/${sessionId}` as Href);
  };

  return (
    <Screen
      withBottomNavPadding
      refreshing={refreshing}
      onRefresh={handleRefresh}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerInfo}>
          <AppText variant="caption" color={Colors.textMuted}>
            PELAKSANAAN PRAKTIKUM (ASPRAK)
          </AppText>
          <AppText variant="h1" numberOfLines={1} style={styles.title}>
            Halo, {currentUser.name.split(' ')[0]}
          </AppText>
          <AppText variant="caption" color={Colors.primary} weight="semibold">
            Asprak • {currentUser.identifier}
          </AppText>
        </View>
      </View>

      {/* Live Real-Time Clock */}
      <LiveClock variant="light" />

      {/* Ringkasan Kelas & Lab Tanggung Jawab Asprak (Read-Only — SRS-S4-03) */}
      <View style={styles.classroomSectionCard}>
        <View style={styles.classroomTopRow}>
          <View style={styles.assignedHeader}>
            <Icon name="school" size={18} color={Colors.primary} />
            <AppText
              variant="caption"
              weight="bold"
              color={Colors.primaryDark}
              style={styles.assignedHeaderText}
            >
              KELAS TANGGUNG JAWAB SAYA ({assignedClasses.length})
            </AppText>
          </View>
        </View>

        {assignedClasses.length === 0 ? (
          <View style={styles.emptyClassroomBox}>
            <AppText variant="caption" color={Colors.textMuted} align="center">
              Belum ada kelas yang ditetapkan kepada Anda. Hubungi Aslab untuk
              penugasan kelas/laboratorium.
            </AppText>
          </View>
        ) : (
          <View style={styles.classBadgeList}>
            {displayedClasses.map((cls) => {
              const assistantsList =
                cls.assistantNames && cls.assistantNames.length > 0
                  ? cls.assistantNames.join(', ')
                  : cls.assistantName;
              return (
                <View key={cls.id} style={styles.classroomItemCard}>
                  <View style={styles.classroomTitleCol}>
                    <AppText variant="bodySm" weight="bold" color={Colors.text}>
                      {cls.courseName || 'Praktikum'} • Kelas {cls.classCode}
                    </AppText>
                    <AppText variant="caption" color={Colors.textSecondary}>
                      Lokasi: {cls.room || 'Lab D'} •{' '}
                      {cls.studentIds?.length || 0} Praktikan
                    </AppText>
                    <AppText
                      variant="caption"
                      color={Colors.primaryDark}
                      weight="medium"
                    >
                      Asprak: {assistantsList}
                    </AppText>
                  </View>
                </View>
              );
            })}

            {assignedClasses.length > 2 ? (
              <Pressable
                onPress={() => setClassesExpanded((prev) => !prev)}
                accessibilityRole="button"
                style={styles.toggleClassesBtn}
              >
                <AppText variant="caption" weight="semibold" color={Colors.primary}>
                  {classesExpanded
                    ? 'Tampilkan lebih sedikit'
                    : `Lihat semua (${assignedClasses.length} kelas)`}
                </AppText>
                <Icon
                  name={classesExpanded ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={Colors.primary}
                />
              </Pressable>
            ) : null}
          </View>
        )}
      </View>

      {/* Pilihan Filter Kelas (Dropdown) */}
      <View style={styles.classSelectorWrap}>
        <SearchablePicker
          label="FILTER SESI PER KELAS"
          modalTitle="Filter Sesi per Kelas"
          placeholder="Semua Kelas"
          searchPlaceholder="Cari kode kelas..."
          iconName="layers-outline"
          value={selectedClassTab}
          options={[
            { value: 'ALL', label: 'Semua Kelas' },
            ...classTabOptions.map((code) => ({
              value: code,
              label: `Kelas ${code}`,
            })),
          ]}
          onSelect={setSelectedClassTab}
        />
      </View>

      {/* Section Header with Calendar & Add Practical Button */}
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleGroup}>
          <AppText variant="title">Jadwal Sesi Praktikum</AppText>
          <AppText variant="caption" color={Colors.textMuted}>
            {classFilteredSessions.length} Sesi Terdaftar
          </AppText>
        </View>

        <View style={styles.headerActionsRow}>
          <Pressable
            onPress={() => setCalendarVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Buka kalender sesi asprak"
            style={({ pressed }) => [
              styles.calendarBtn,
              pressed && styles.actionPressed,
            ]}
          >
            <BoxIcon name="calendar" size={16} color={Colors.primaryDark} />
            <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
              Kalender
            </AppText>
          </Pressable>

          <CustomButton
            title="Tambah Sesi"
            size="sm"
            variant="primary"
            fullWidth={false}
            style={styles.addButton}
            icon={<Icon name="add" size={16} color={Colors.textWhite} />}
            onPress={() => setCreateModalVisible(true)}
          />
        </View>
      </View>

      {/* Spotlight Sesi Berlangsung + Kartu Jadwal Mendatang & Kalender */}
      {classFilteredSessions.length === 0 ? (
        <EmptyState
          title="Tidak Ada Sesi"
          message="Belum ada jadwal sesi praktikum pada kelas yang Anda ampu."
          iconName="calendar-outline"
          actionLabel="Tambah Sesi Praktikum Baru"
          onAction={() => setCreateModalVisible(true)}
        />
      ) : (
        <View style={styles.scheduleStack}>
          {activeSession ? (
            <SessionCard
              session={activeSession}
              variant="hero"
              actionLabel="Kelola Sesi"
              actionIcon="arrow-forward"
              onPress={() => handleOpenDetail(activeSession.id)}
            />
          ) : null}

          <Card variant="default" padding="md" style={styles.scheduleCard}>
            <View style={styles.scheduleHeader}>
              <View style={styles.scheduleTitleCol}>
                <AppText variant="bodySm" weight="bold">
                  Jadwal Mendatang
                </AppText>
                <AppText variant="caption" color={Colors.textMuted}>
                  {upcomingSpotlight.length > 0
                    ? `${upcomingSpotlight.length} jadwal terdekat`
                    : 'Sesi selesai tersimpan di Kalender'}
                </AppText>
              </View>
              <Pressable
                onPress={() => setCalendarVisible(true)}
                style={({ pressed }) => [
                  styles.calendarTriggerLink,
                  pressed && styles.actionPressed,
                ]}
              >
                <AppText variant="caption" weight="bold" color={Colors.primary}>
                  Semua ({classFilteredSessions.length})
                </AppText>
                <Icon name="chevron-forward" size={14} color={Colors.primary} />
              </Pressable>
            </View>

            {upcomingSpotlight.length === 0 ? (
              <View style={styles.emptySpotlight}>
                <AppText variant="bodySm" color={Colors.textMuted} align="center">
                  Tidak ada sesi mendatang terjadwal. Ketuk Kalender untuk mengelola {classFilteredSessions.length} sesi lainnya.
                </AppText>
                <CustomButton
                  title={`Buka Kalender (${classFilteredSessions.length} Sesi)`}
                  variant="outline"
                  size="sm"
                  icon={<BoxIcon name="calendar" size={15} color={Colors.primary} />}
                  onPress={() => setCalendarVisible(true)}
                />
              </View>
            ) : (
              <View style={styles.spotlightList}>
                {upcomingSpotlight.map((session, idx) => (
                  <Pressable
                    key={session.id}
                    onPress={() => handleOpenDetail(session.id)}
                    style={({ pressed }) => [
                      styles.spotlightRow,
                      idx > 0 && styles.spotlightRowDivider,
                      pressed && styles.actionPressed,
                    ]}
                  >
                    <View style={styles.spotlightInfo}>
                      <AppText variant="bodySm" weight="bold" numberOfLines={1}>
                        {session.courseName} (Kelas {session.classCode})
                      </AppText>
                      <AppText variant="caption" color={Colors.textSecondary}>
                        {formatDateIndonesian(session.date)} • {session.timeSlot}
                      </AppText>
                      <AppText variant="caption" color={Colors.textMuted}>
                        {session.deliveryMode === 'ONLINE'
                          ? 'Daring (Online)'
                          : session.room}
                      </AppText>
                    </View>
                    <View style={styles.spotlightRight}>
                      <StatusBadge
                        status={session.status}
                        sessionDate={session.date}
                        size="sm"
                      />
                      <Icon name="chevron-forward" size={16} color={Colors.textMuted} />
                    </View>
                  </Pressable>
                ))}

                <Pressable
                  onPress={() => setCalendarVisible(true)}
                  style={styles.calendarFooterLink}
                >
                  <AppText variant="caption" weight="bold" color={Colors.primary}>
                    Lihat semua {classFilteredSessions.length} sesi di Kalender →
                  </AppText>
                </Pressable>
              </View>
            )}
          </Card>
        </View>
      )}

      {/* Create Session Modal */}
      <CreateSessionModal
        visible={createModalVisible}
        onClose={() => setCreateModalVisible(false)}
        onSubmit={handleCreateSession}
        defaultClassCode={
          selectedClassTab !== 'ALL'
            ? selectedClassTab
            : classTabOptions[0] || 'A1'
        }
        availableClasses={
          classTabOptions.length > 0
            ? classTabOptions
            : ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2']
        }
        classObjects={assignedClasses}
      />

      {/* Feedback Modal */}
      <FeedbackModal
        visible={feedbackState.visible}
        type={feedbackState.type}
        title={feedbackState.title}
        message={feedbackState.message}
        primaryLabel="Mengerti"
        onPrimary={() =>
          setFeedbackState((prev) => ({ ...prev, visible: false }))
        }
        onClose={() =>
          setFeedbackState((prev) => ({ ...prev, visible: false }))
        }
      />

      {/* Kalender Bulanan Sesi Asprak */}
      <SessionCalendarModal
        visible={calendarVisible}
        title="Kalender Sesi Asprak"
        sessions={classFilteredSessions}
        onClose={() => setCalendarVisible(false)}
        onSelectSession={(s) => handleOpenDetail(s.id)}
        actionLabel="Kelola Sesi"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
    paddingTop: Spacing.xs,
  },
  headerInfo: {
    flex: 1,
  },
  title: {
    marginTop: 2,
    marginBottom: 2,
  },
  classroomSectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  classroomTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  assignedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flex: 1,
  },
  assignedHeaderText: {
    flexShrink: 1,
  },
  emptyClassroomBox: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
  },
  classBadgeList: {
    gap: Spacing.sm,
  },
  classroomItemCard: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.sm + 2,
  },
  classroomTitleCol: {
    gap: Spacing.xxs,
  },
  toggleClassesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs + 2,
    marginTop: Spacing.xxs,
  },
  classSelectorWrap: {
    marginBottom: Spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  sectionTitleGroup: {
    flex: 1,
    marginRight: Spacing.xs,
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  calendarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryBg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm + 2,
    minHeight: 36,
  },
  actionPressed: {
    opacity: 0.8,
  },
  addButton: {
    flexShrink: 0,
  },
  scheduleStack: {
    gap: Spacing.sm,
  },
  scheduleCard: {
    gap: Spacing.sm,
  },
  scheduleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  scheduleTitleCol: {
    flex: 1,
    gap: 2,
  },
  calendarTriggerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  emptySpotlight: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  spotlightList: {
    gap: Spacing.xs,
  },
  spotlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
  },
  spotlightRowDivider: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  spotlightInfo: {
    flex: 1,
    gap: 2,
  },
  spotlightRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  calendarFooterLink: {
    alignItems: 'center',
    paddingTop: Spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
});
