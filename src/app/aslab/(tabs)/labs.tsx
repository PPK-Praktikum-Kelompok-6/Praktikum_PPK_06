import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { FeedbackModal, FeedbackType } from '@/components/ui/FeedbackModal';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { SearchablePicker } from '@/components/ui/SearchablePicker';
import { OFFICIAL_COURSES } from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { ClassConfigModal } from '@/features/labs/components/ClassConfigModal';
import { LabConfigModal } from '@/features/labs/components/LabConfigModal';
import {
  assignAssistantToClass,
  subscribeAllClasses,
  toggleActiveClass,
} from '@/services/admin';
import { AuthUser, getDemoAccounts, subscribeAllUsers } from '@/services/auth';
import { subscribeLabs } from '@/services/labs';
import { PracticalClass } from '@/services/sessions';
import { useCurrentUser } from '@/store/hooks';
import { LabLocation } from '@/types/lab';
import {
  DEFAULT_FINE_AMOUNT,
  DEFAULT_GRACE_PERIOD_MINUTES,
  formatRupiah,
} from '@/utils/lateness';

type ManagementSection = 'LABS' | 'CLASSES';

export default function AslabLabsManagementScreen() {
  const { currentUser } = useCurrentUser();
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<ManagementSection>('LABS');

  // State Laboratorium
  const [labs, setLabs] = useState<LabLocation[]>([]);
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingLab, setEditingLab] = useState<LabLocation | null>(null);

  // State Kelas & Plotting Asprak (gabungan dari Admin)
  const [classes, setClasses] = useState<PracticalClass[]>([]);
  const [allUsers, setAllUsers] = useState<AuthUser[]>([]);
  const [selectedClass, setSelectedClass] = useState<PracticalClass | null>(null);
  const [classModalVisible, setClassModalVisible] = useState(false);
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [submittingClass, setSubmittingClass] = useState(false);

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
    const unsubLabs = subscribeLabs((list) => setLabs(list));
    const unsubClasses = subscribeAllClasses((list) => setClasses(list));
    const unsubUsers = subscribeAllUsers((list) => setAllUsers(list));
    return () => {
      unsubLabs();
      unsubClasses();
      unsubUsers();
    };
  }, []);

  const availableAssistants = useMemo(() => {
    const byUid = new Map<string, AuthUser>();
    getDemoAccounts()
      .filter((acc) => acc.role === 'ASSISTANT')
      .forEach((acc) => byUid.set(acc.uid, acc));
    allUsers
      .filter(
        (u) =>
          u.role === 'ASSISTANT' &&
          (!u.approvalStatus || u.approvalStatus === 'APPROVED')
      )
      .forEach((u) => byUid.set(u.uid, u));
    return Array.from(byUid.values());
  }, [allUsers]);

  const filteredLabs = useMemo(() => {
    if (courseFilter === 'ALL') return labs;
    return labs.filter(
      (l) => (l.courseName || '').toLowerCase() === courseFilter.toLowerCase()
    );
  }, [labs, courseFilter]);

  const handleOpenCreate = () => {
    setEditingLab(null);
    setModalVisible(true);
  };

  const handleOpenEdit = (lab: LabLocation) => {
    setEditingLab(lab);
    setModalVisible(true);
  };

  const handleOpenAssign = (cls: PracticalClass) => {
    setSelectedClass(cls);
    setAssignModalVisible(true);
  };

  const handleSelectAssistant = async (ast: AuthUser) => {
    if (!selectedClass) return;

    setSubmittingClass(true);
    try {
      await assignAssistantToClass(
        selectedClass.id,
        selectedClass.classCode,
        ast.uid,
        ast.name,
        {
          courseName: selectedClass.courseName,
          room: selectedClass.room,
        }
      );
      setFeedback({
        visible: true,
        type: 'success',
        title: 'Penugasan Berhasil',
        message: `Asprak ${ast.name} (${ast.identifier}) berhasil ditetapkan sebagai penanggung jawab ${selectedClass.courseName || ''} Kelas ${selectedClass.classCode}.`,
      });
      setAssignModalVisible(false);
      setSelectedClass(null);
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Menugaskan Asprak',
        message: err?.message || 'Terjadi kesalahan sistem.',
      });
    } finally {
      setSubmittingClass(false);
    }
  };

  const handleUnassignAssistant = async () => {
    if (!selectedClass) return;
    setSubmittingClass(true);
    try {
      await assignAssistantToClass(
        selectedClass.id,
        selectedClass.classCode,
        '',
        'Belum Ditugaskan',
        {
          courseName: selectedClass.courseName,
          room: selectedClass.room,
        }
      );
      setFeedback({
        visible: true,
        type: 'info',
        title: 'Penugasan Asprak Direset',
        message: `Penanggung jawab untuk ${selectedClass.courseName || ''} Kelas ${selectedClass.classCode} telah dikosongkan.`,
      });
      setAssignModalVisible(false);
      setSelectedClass(null);
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Mengosongkan Asprak',
        message: err?.message || 'Terjadi kesalahan sistem.',
      });
    } finally {
      setSubmittingClass(false);
    }
  };

  const handleToggleActiveClass = async (cls: PracticalClass) => {
    const nextState = cls.isOpen === false;
    try {
      await toggleActiveClass(cls.id, cls.classCode, nextState);
      setFeedback({
        visible: true,
        type: 'info',
        title: nextState ? 'Pendaftaran Kelas Dibuka' : 'Pendaftaran Kelas Ditutup',
        message: `Status ketersediaan pendaftaran untuk Kelas ${cls.classCode} sekarang ${
          nextState ? 'DIBUKA' : 'DITUTUP'
        }.`,
      });
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Mengubah Status',
        message: err?.message || 'Terjadi kesalahan sistem.',
      });
    }
  };

  return (
    <Screen scroll withBottomNavPadding contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <AppText variant="caption" color={Colors.primary} weight="bold">
          MANAJEMEN LAB & KELAS (ASLAB)
        </AppText>
        <AppText variant="h1" style={styles.title}>
          {section === 'LABS' ? 'Daftar & Kebijakan Lab' : 'Kelas & Plotting Asprak'}
        </AppText>
        <AppText variant="bodySm" color={Colors.textSecondary}>
          {section === 'LABS'
            ? 'Tambah laboratorium satuan, atur titik GPS, cakupan radius presensi, batas keterlambatan, dan nominal denda.'
            : 'Kelola status kelas praktikum, pantau kode gabung, dan tugaskan Asprak penanggung jawab tiap kelas.'}
        </AppText>
      </View>

      {/* Switcher: Laboratorium vs Kelas & Asprak */}
      <View style={styles.sectionSwitchRow}>
        <Pressable
          onPress={() => setSection('LABS')}
          style={[
            styles.switchBtn,
            section === 'LABS' && styles.switchBtnActive,
          ]}
        >
          <Icon
            name="business-outline"
            size={16}
            color={section === 'LABS' ? Colors.textWhite : Colors.textSecondary}
          />
          <AppText
            variant="caption"
            weight="bold"
            color={section === 'LABS' ? Colors.textWhite : Colors.textSecondary}
          >
            Laboratorium ({labs.length})
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => setSection('CLASSES')}
          style={[
            styles.switchBtn,
            section === 'CLASSES' && styles.switchBtnActive,
          ]}
        >
          <Icon
            name="school-outline"
            size={16}
            color={section === 'CLASSES' ? Colors.textWhite : Colors.textSecondary}
          />
          <AppText
            variant="caption"
            weight="bold"
            color={section === 'CLASSES' ? Colors.textWhite : Colors.textSecondary}
          >
            Kelas & Asprak ({classes.length})
          </AppText>
        </Pressable>
      </View>

      {section === 'LABS' ? (
        <>
          <CustomButton
            title="+ Tambah Laboratorium (Single Insert)"
            variant="primary"
            size="md"
            icon={<Icon name="add-circle-outline" size={20} color={Colors.textWhite} />}
            onPress={handleOpenCreate}
          />

          {/* Filter berdasarkan Mata Kuliah */}
          <SearchablePicker
            label="FILTER MATA KULIAH"
            modalTitle="Filter Laboratorium per Mata Kuliah"
            searchPlaceholder="Cari nama mata kuliah..."
            value={courseFilter}
            options={[
              { value: 'ALL', label: `Semua Mata Kuliah (${labs.length})` },
              ...OFFICIAL_COURSES.map((course) => ({
                value: course,
                label: course,
              })),
            ]}
            onSelect={setCourseFilter}
          />

          {filteredLabs.length === 0 ? (
            <EmptyState
              title="Tidak Ada Lab"
              message="Belum ada laboratorium yang terdaftar untuk filter mata kuliah ini."
              iconName="business-outline"
              actionLabel="Tambah Laboratorium"
              onAction={handleOpenCreate}
            />
          ) : (
            <View style={styles.listStack}>
              {filteredLabs.map((lab) => {
                const grace = lab.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES;
                const fine = lab.fineAmount ?? DEFAULT_FINE_AMOUNT;
                const studentCount = (lab.assignedStudentIds ?? []).length;
                const assistantCount = (lab.assignedAssistantIds ?? []).length;

                return (
                  <Card key={lab.id} variant="default" padding="md" style={styles.labCard}>
                    <View style={styles.cardHeader}>
                      <View style={styles.titleCol}>
                        <AppText variant="title" weight="bold">
                          {lab.name}
                        </AppText>
                        <View style={styles.inlineMeta}>
                          <BoxIcon name="buildings" size={14} color={Colors.textSecondary} />
                          <AppText variant="caption" color={Colors.textSecondary}>
                            {lab.building}
                          </AppText>
                        </View>
                      </View>
                      {lab.courseName ? (
                        <Badge label={lab.courseName} variant="primary" size="sm" />
                      ) : (
                        <Badge label="Umum" variant="closed" size="sm" />
                      )}
                    </View>

                    <View style={styles.policyBox}>
                      <View style={styles.policyRow}>
                        <View style={styles.inlineMeta}>
                          <Icon name="locate-outline" size={14} color={Colors.primary} />
                          <AppText variant="caption" color={Colors.textSecondary}>
                            Radius Presensi:{' '}
                            <AppText variant="caption" weight="bold">
                              {lab.radiusMeters} m
                            </AppText>
                          </AppText>
                        </View>
                        <View style={styles.inlineMeta}>
                          <Icon name="time-outline" size={14} color={Colors.warning} />
                          <AppText variant="caption" color={Colors.textSecondary}>
                            Batas Telat:{' '}
                            <AppText variant="caption" weight="bold">
                              {grace} menit
                            </AppText>
                          </AppText>
                        </View>
                      </View>

                      <View style={styles.policyRow}>
                        <View style={styles.inlineMeta}>
                          <Icon name="cash-outline" size={14} color={Colors.danger} />
                          <AppText variant="caption" color={Colors.textSecondary}>
                            Denda Tetap:{' '}
                            <AppText variant="caption" weight="bold">
                              {formatRupiah(fine)}
                            </AppText>
                          </AppText>
                        </View>
                        <View style={styles.inlineMeta}>
                          <Icon name="people-outline" size={14} color={Colors.primary} />
                          <AppText variant="caption" color={Colors.textSecondary}>
                            {studentCount} Praktikan • {assistantCount} Asprak
                          </AppText>
                        </View>
                      </View>

                      <View style={styles.inlineMeta}>
                        <Icon name="navigate-outline" size={13} color={Colors.textMuted} />
                        <AppText variant="caption" color={Colors.textMuted}>
                          GPS: {lab.latitude.toFixed(5)}, {lab.longitude.toFixed(5)}
                        </AppText>
                      </View>
                    </View>

                    <CustomButton
                      title="Edit Lokasi, Radius & Denda"
                      variant="outline"
                      size="sm"
                      icon={<Icon name="create-outline" size={16} color={Colors.primary} />}
                      onPress={() => handleOpenEdit(lab)}
                    />
                  </Card>
                );
              })}
            </View>
          )}
        </>
      ) : (
        <>
          <CustomButton
            title="+ Tambah Kelas (Single Insert)"
            variant="primary"
            size="md"
            icon={<Icon name="add-circle-outline" size={20} color={Colors.textWhite} />}
            onPress={() => setClassModalVisible(true)}
          />

          {/* Rekap Penugasan Asprak */}
          <Card variant="accent" padding="md" style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Icon name="shield-checkmark" size={20} color={Colors.primary} />
              <AppText
                variant="caption"
                weight="bold"
                color={Colors.primaryDark}
                style={styles.flexText}
              >
                REKAP PENUGASAN ASPRAK SAAT INI
              </AppText>
            </View>
            <View style={styles.summaryList}>
              {availableAssistants.map((ast) => {
                const assignedClasses = classes.filter((c) => {
                  const ids = c.assistantIds || (c.assistantId ? [c.assistantId] : []);
                  const names =
                    c.assistantNames || (c.assistantName ? [c.assistantName] : []);
                  const firstName = ast.name.toLowerCase().split(' ')[0];
                  return (
                    ids.includes(ast.uid) ||
                    names.some((n) => n.toLowerCase().includes(firstName))
                  );
                });
                return (
                  <View key={ast.uid} style={styles.assistantSummaryRow}>
                    <View style={styles.astInfoCol}>
                      <AppText variant="bodySm" weight="semibold">
                        {ast.name} ({ast.identifier})
                      </AppText>
                      <AppText variant="caption" color={Colors.textMuted}>
                        {assignedClasses.length > 0
                          ? `Mengampu: ${assignedClasses
                              .map((c) => `${c.courseName || 'Kelas'} (${c.classCode})`)
                              .join(', ')}`
                          : 'Belum ada kelas yang ditugaskan'}
                      </AppText>
                    </View>
                    <Badge
                      label={`${assignedClasses.length} Kelas`}
                      variant={assignedClasses.length > 0 ? 'primary' : 'closed'}
                      size="sm"
                    />
                  </View>
                );
              })}
            </View>
          </Card>

          {classes.length === 0 ? (
            <EmptyState
              title="Tidak Ada Data Kelas"
              message="Belum ada kelas praktikum yang terdaftar di sistem."
              iconName="school-outline"
            />
          ) : (
            <View style={styles.listStack}>
              {classes.map((cls) => (
                <Card key={cls.id} variant="default" padding="md" style={styles.labCard}>
                  <View style={styles.classCardTop}>
                    <View style={styles.classBadge}>
                      <AppText variant="h2" weight="bold" color={Colors.primary}>
                        {cls.classCode}
                      </AppText>
                    </View>

                    <View style={styles.classDetails}>
                      <View style={styles.classTitleRow}>
                        <AppText
                          variant="title"
                          weight="bold"
                          style={styles.flexText}
                        >
                          {cls.courseName || `Kelas ${cls.classCode}`}
                        </AppText>
                        <Badge
                          label={cls.isOpen !== false ? 'Terbuka' : 'Ditutup'}
                          variant={cls.isOpen !== false ? 'open' : 'closed'}
                          size="sm"
                          showDot
                        />
                      </View>
                      <AppText variant="caption" color={Colors.textMuted}>
                        Ruangan: {cls.room || 'Lab D'} • {cls.studentIds?.length || 0}{' '}
                        Praktikan Terdaftar
                      </AppText>
                      <AppText variant="caption" color={Colors.textSecondary}>
                        Kode Praktikan: {cls.studentJoinCode || '-'} • Invite Asprak:{' '}
                        {cls.assistantInviteCode || '-'}
                      </AppText>
                      <View style={styles.inlineMeta}>
                        <Icon name="people" size={13} color={Colors.primary} />
                        <AppText
                          variant="caption"
                          weight="semibold"
                          color={Colors.primary}
                          style={styles.flexText}
                        >
                          Asprak:{' '}
                          {(cls.assistantNames && cls.assistantNames.length > 0
                            ? cls.assistantNames.join(', ')
                            : cls.assistantName) || 'Belum Ditugaskan'}
                        </AppText>
                      </View>
                    </View>
                  </View>

                  <View style={styles.classActionRow}>
                    <CustomButton
                      title={cls.isOpen !== false ? 'Tutup Kelas' : 'Buka Kelas'}
                      variant="outline"
                      size="sm"
                      fullWidth={false}
                      style={styles.classActionBtn}
                      onPress={() => handleToggleActiveClass(cls)}
                    />
                    <CustomButton
                      title="Atur Asprak"
                      variant="primary"
                      size="sm"
                      fullWidth={false}
                      style={styles.classActionBtn}
                      onPress={() => handleOpenAssign(cls)}
                    />
                  </View>
                </Card>
              ))}
            </View>
          )}
        </>
      )}

      <LabConfigModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        initialLab={editingLab}
        aslabId={currentUser.id}
        aslabName={currentUser.name}
        onSuccess={(saved) => {
          setFeedback({
            visible: true,
            type: 'success',
            title: editingLab ? 'Laboratorium Diperbarui' : 'Laboratorium Ditambahkan',
            message: `Data ${saved.name} (${saved.courseName || 'Umum'}) beserta radius ${saved.radiusMeters} m, batas telat ${saved.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES} menit, dan denda ${formatRupiah(saved.fineAmount ?? DEFAULT_FINE_AMOUNT)} berhasil disimpan ke Firestore.`,
          });
        }}
      />

      <ClassConfigModal
        visible={classModalVisible}
        onClose={() => setClassModalVisible(false)}
        existingClasses={classes}
        labs={labs}
        assistants={availableAssistants}
        aslabName={currentUser.name}
        onSuccess={({ cls, isUpdate }) => {
          setFeedback({
            visible: true,
            type: 'success',
            title: isUpdate ? 'Kelas Diperbarui' : 'Kelas Baru Ditambahkan',
            message: `Kelas ${cls.courseName} (${cls.classCode}) di ${cls.room || 'Lab'} berhasil ${
              isUpdate ? 'diperbarui' : 'ditambahkan'
            } dengan kode gabung ${cls.studentJoinCode || '-'}.`,
          });
        }}
      />

      {/* Modal Pilih Asprak untuk Kelas */}
      <Modal
        visible={assignModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAssignModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setAssignModalVisible(false)}
        />
        <View
          style={[
            styles.modalSheet,
            { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.md },
          ]}
        >
          <AppText variant="title" weight="bold">
            Tugaskan Asprak ke Kelas {selectedClass?.classCode}
          </AppText>
          <AppText variant="caption" color={Colors.textMuted}>
            Pilih asisten praktikum yang bertanggung jawab atas sesi & presensi kelas ini:
          </AppText>

          <ScrollView style={styles.assignScroll}>
            {availableAssistants.map((ast) => {
              const isCurrent = selectedClass?.assistantId === ast.uid;
              return (
                <Pressable
                  key={ast.uid}
                  disabled={submittingClass}
                  style={[
                    styles.astOption,
                    isCurrent && styles.astOptionCurrent,
                  ]}
                  onPress={() => handleSelectAssistant(ast)}
                >
                  <View style={styles.astOptionLeft}>
                    <View style={styles.astAvatar}>
                      <Icon
                        name="person"
                        size={18}
                        color={isCurrent ? Colors.textWhite : Colors.primary}
                      />
                    </View>
                    <View style={styles.flexText}>
                      <AppText variant="bodySm" weight="bold">
                        {ast.name}
                      </AppText>
                      <AppText variant="caption" color={Colors.textMuted}>
                        {ast.identifier} • {ast.email}
                      </AppText>
                    </View>
                  </View>
                  {isCurrent ? (
                    <Badge label="Aktif" variant="open" size="sm" />
                  ) : (
                    <Icon name="chevron-forward" size={18} color={Colors.textMuted} />
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          {selectedClass?.assistantId ? (
            <CustomButton
              title="Kosongkan Asprak (Reset)"
              variant="danger"
              size="sm"
              loading={submittingClass}
              onPress={handleUnassignAssistant}
            />
          ) : null}

          <CustomButton
            title="Tutup"
            variant="outline"
            size="md"
            onPress={() => setAssignModalVisible(false)}
          />
        </View>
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
  listStack: {
    gap: Spacing.sm,
  },
  labCard: {
    gap: Spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  flexText: {
    flex: 1,
  },
  policyBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  policyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  summaryCard: {
    gap: Spacing.sm,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  summaryList: {
    gap: Spacing.xs,
  },
  assistantSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  astInfoCol: {
    flex: 1,
    gap: 1,
  },
  classCardTop: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'flex-start',
  },
  classBadge: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryBg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  classDetails: {
    flex: 1,
    gap: 4,
  },
  classTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  classActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  classActionBtn: {
    flex: 1,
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
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm,
    maxHeight: '80%',
  },
  assignScroll: {
    maxHeight: 300,
  },
  astOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.sm + 2,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.xs,
    gap: Spacing.sm,
  },
  astOptionCurrent: {
    backgroundColor: Colors.primaryBg,
    borderColor: Colors.primary,
  },
  astOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  astAvatar: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
