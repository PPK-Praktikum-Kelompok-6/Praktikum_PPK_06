import React, { useMemo, useState, useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { FeedbackModal } from '@/components/ui/FeedbackModal';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { OFFICIAL_COURSES } from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { LabConfigModal } from '@/features/labs/components/LabConfigModal';
import { subscribeLabs } from '@/services/labs';
import { useCurrentUser } from '@/store/hooks';
import { LabLocation } from '@/types/lab';
import {
  DEFAULT_FINE_AMOUNT,
  DEFAULT_GRACE_PERIOD_MINUTES,
  formatRupiah,
} from '@/utils/lateness';

export default function AslabLabsManagementScreen() {
  const { currentUser } = useCurrentUser();
  const [labs, setLabs] = useState<LabLocation[]>([]);
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingLab, setEditingLab] = useState<LabLocation | null>(null);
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
    const unsub = subscribeLabs((list) => setLabs(list));
    return () => unsub();
  }, []);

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

  return (
    <Screen scroll withBottomNavPadding contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <AppText variant="caption" color={Colors.primary} weight="bold">
          MANAJEMEN LABORATORIUM
        </AppText>
        <AppText variant="h1" style={styles.title}>
          Daftar & Kebijakan Lab
        </AppText>
        <AppText variant="bodySm" color={Colors.textSecondary}>
          Tambah laboratorium satuan, atur titik GPS, cakupan radius presensi, batas keterlambatan, dan nominal denda.
        </AppText>
      </View>

      <CustomButton
        title="+ Tambah Laboratorium (Single Insert)"
        variant="primary"
        size="md"
        icon={<Icon name="add-circle-outline" size={20} color={Colors.textWhite} />}
        onPress={handleOpenCreate}
      />

      {/* Filter berdasarkan Mata Kuliah */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterScroll}
      >
        <Pressable
          onPress={() => setCourseFilter('ALL')}
          style={[
            styles.filterChip,
            courseFilter === 'ALL' && styles.filterChipActive,
          ]}
        >
          <AppText
            variant="caption"
            weight={courseFilter === 'ALL' ? 'bold' : 'medium'}
            color={courseFilter === 'ALL' ? Colors.textWhite : Colors.textSecondary}
          >
            Semua ({labs.length})
          </AppText>
        </Pressable>

        {OFFICIAL_COURSES.map((course) => {
          const active = courseFilter === course;
          return (
            <Pressable
              key={course}
              onPress={() => setCourseFilter(course)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <AppText
                variant="caption"
                weight={active ? 'bold' : 'medium'}
                color={active ? Colors.textWhite : Colors.textSecondary}
              >
                {course}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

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
                        Radius Presensi: <AppText variant="caption" weight="bold">{lab.radiusMeters} m</AppText>
                      </AppText>
                    </View>
                    <View style={styles.inlineMeta}>
                      <Icon name="time-outline" size={14} color={Colors.warning} />
                      <AppText variant="caption" color={Colors.textSecondary}>
                        Batas Telat: <AppText variant="caption" weight="bold">{grace} menit</AppText>
                      </AppText>
                    </View>
                  </View>

                  <View style={styles.policyRow}>
                    <View style={styles.inlineMeta}>
                      <Icon name="cash-outline" size={14} color={Colors.danger} />
                      <AppText variant="caption" color={Colors.textSecondary}>
                        Denda Tetap: <AppText variant="caption" weight="bold">{formatRupiah(fine)}</AppText>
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

      <LabConfigModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        initialLab={editingLab}
        aslabId={currentUser.id}
        aslabName={currentUser.name}
        onSuccess={(saved) => {
          setFeedback({
            visible: true,
            title: editingLab ? 'Laboratorium Diperbarui' : 'Laboratorium Ditambahkan',
            message: `Data ${saved.name} (${saved.courseName || 'Umum'}) beserta radius ${saved.radiusMeters} m, batas telat ${saved.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES} menit, dan denda ${formatRupiah(saved.fineAmount ?? DEFAULT_FINE_AMOUNT)} berhasil disimpan ke Firestore.`,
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
  filterScroll: {
    gap: Spacing.xs,
    paddingVertical: 2,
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
});
