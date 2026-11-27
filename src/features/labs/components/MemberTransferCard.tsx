import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { AuthUser } from '@/services/auth';
import {
  transferAssistantBetweenLabs,
  transferStudentBetweenLabs,
} from '@/services/labs';
import { LabLocation } from '@/types/lab';

export type TransferMemberKind = 'STUDENT' | 'ASSISTANT';

export interface MemberTransferCardProps {
  labs: LabLocation[];
  users: AuthUser[];
  currentUserName?: string;
  onTransferComplete?: (message: string) => void;
  onTransferError?: (message: string) => void;
}

export function MemberTransferCard({
  labs,
  users,
  currentUserName,
  onTransferComplete,
  onTransferError,
}: MemberTransferCardProps) {
  const [memberKind, setMemberKind] = useState<TransferMemberKind>('STUDENT');
  const [fromLabId, setFromLabId] = useState<string>('');
  const [toLabId, setToLabId] = useState<string>('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [searchText, setSearchText] = useState('');
  const [transferring, setTransferring] = useState(false);

  const effectiveFromLabId = useMemo(() => {
    if (fromLabId && labs.some((l) => l.id === fromLabId)) {
      return fromLabId;
    }
    const firstWithMembers = labs.find((l) =>
      memberKind === 'STUDENT'
        ? (l.assignedStudentIds ?? []).length > 0
        : (l.assignedAssistantIds ?? []).length > 0
    );
    return firstWithMembers?.id || labs[0]?.id || '';
  }, [fromLabId, labs, memberKind]);

  const effectiveToLabId = useMemo(() => {
    if (
      toLabId &&
      toLabId !== effectiveFromLabId &&
      labs.some((l) => l.id === toLabId)
    ) {
      return toLabId;
    }
    return labs.find((l) => l.id !== effectiveFromLabId)?.id || '';
  }, [toLabId, effectiveFromLabId, labs]);

  const sourceLab = labs.find((l) => l.id === effectiveFromLabId);
  const targetLab = labs.find((l) => l.id === effectiveToLabId);

  const memberIdsInSource = useMemo(() => {
    if (!sourceLab) return [];
    return memberKind === 'STUDENT'
      ? sourceLab.assignedStudentIds ?? []
      : sourceLab.assignedAssistantIds ?? [];
  }, [sourceLab, memberKind]);

  const resolvedMembers = useMemo(() => {
    const queryLower = searchText.trim().toLowerCase();
    return memberIdsInSource
      .map((id) => {
        const matched = users.find((u) => u.uid === id);
        return {
          uid: id,
          name: matched?.name || id,
          identifier: matched?.identifier || '-',
          email: matched?.email || '',
        };
      })
      .filter((m) => {
        if (!queryLower) return true;
        return (
          m.name.toLowerCase().includes(queryLower) ||
          m.identifier.toLowerCase().includes(queryLower) ||
          m.email.toLowerCase().includes(queryLower)
        );
      });
  }, [memberIdsInSource, users, searchText]);

  const activeMember = resolvedMembers.find((m) => m.uid === selectedMemberId);

  const handleKindChange = (kind: TransferMemberKind) => {
    setMemberKind(kind);
    setSelectedMemberId('');
    setSearchText('');
  };

  const handleTransfer = async () => {
    if (!effectiveFromLabId || !effectiveToLabId || !selectedMemberId) {
      onTransferError?.(
        'Pilih laboratorium asal, anggota yang dipindahkan, dan laboratorium tujuan.'
      );
      return;
    }

    setTransferring(true);
    try {
      if (memberKind === 'STUDENT') {
        await transferStudentBetweenLabs({
          studentId: selectedMemberId,
          fromLabId: effectiveFromLabId,
          toLabId: effectiveToLabId,
          updatedBy: currentUserName,
        });
      } else {
        await transferAssistantBetweenLabs({
          assistantId: selectedMemberId,
          fromLabId: effectiveFromLabId,
          toLabId: effectiveToLabId,
          updatedBy: currentUserName,
        });
      }

      const roleLabel = memberKind === 'STUDENT' ? 'Praktikan' : 'Aslab/Asprak';
      const memberLabel = activeMember?.name || selectedMemberId;
      setSelectedMemberId('');
      onTransferComplete?.(
        `${roleLabel} "${memberLabel}" berhasil dipindahkan dari ${sourceLab?.name} ke ${targetLab?.name} tanpa mengubah jadwal praktikum.`
      );
    } catch (err: any) {
      onTransferError?.(err?.message || 'Gagal memindahkan anggota laboratorium.');
    } finally {
      setTransferring(false);
    }
  };

  if (labs.length < 2) {
    return (
      <EmptyState
        title="Minimal 2 Laboratorium"
        message="Tambahkan minimal 2 laboratorium agar dapat memindahkan praktikan atau aslab/asprak antar lab."
        iconName="swap-horizontal-outline"
      />
    );
  }

  return (
    <View style={styles.container}>
      {/* Switcher: Praktikan vs Aslab/Asprak */}
      <View style={styles.modeSwitchRow}>
        <Pressable
          onPress={() => handleKindChange('STUDENT')}
          style={[
            styles.modeBtn,
            memberKind === 'STUDENT' && styles.modeBtnActive,
          ]}
        >
          <Icon
            name="people-outline"
            size={16}
            color={memberKind === 'STUDENT' ? Colors.textWhite : Colors.textSecondary}
          />
          <AppText
            variant="bodySm"
            weight="bold"
            color={memberKind === 'STUDENT' ? Colors.textWhite : Colors.textSecondary}
          >
            Pindah Praktikan
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => handleKindChange('ASSISTANT')}
          style={[
            styles.modeBtn,
            memberKind === 'ASSISTANT' && styles.modeBtnActive,
          ]}
        >
          <Icon
            name="school-outline"
            size={16}
            color={memberKind === 'ASSISTANT' ? Colors.textWhite : Colors.textSecondary}
          />
          <AppText
            variant="bodySm"
            weight="bold"
            color={memberKind === 'ASSISTANT' ? Colors.textWhite : Colors.textSecondary}
          >
            Pindah Aslab / Asprak
          </AppText>
        </Pressable>
      </View>

      {/* Catatan aturan bisnis */}
      <Card variant="accent" padding="sm" style={styles.noticeCard}>
        <Icon name="information-circle-outline" size={18} color={Colors.primaryDark} />
        <AppText variant="caption" color={Colors.primaryDark} style={styles.flexText}>
          Perpindahan anggota hanya memindahkan distribusi keanggotaan antar laboratorium tanpa memindahkan jadwal sesi praktikum.
        </AppText>
      </Card>

      {/* Langkah 1: Pilih Lab Asal */}
      <Card variant="default" padding="md" style={styles.stepCard}>
        <AppText variant="caption" weight="bold" color={Colors.textMuted}>
          1. PILIH LABORATORIUM ASAL
        </AppText>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.labChipsRow}
        >
          {labs.map((lab) => {
            const count =
              memberKind === 'STUDENT'
                ? (lab.assignedStudentIds ?? []).length
                : (lab.assignedAssistantIds ?? []).length;
            const selected = lab.id === effectiveFromLabId;
            return (
              <Pressable
                key={lab.id}
                onPress={() => {
                  setFromLabId(lab.id);
                  setSelectedMemberId('');
                }}
                style={[styles.labChip, selected && styles.labChipSelected]}
              >
                <AppText
                  variant="bodySm"
                  weight="bold"
                  color={selected ? Colors.textWhite : Colors.text}
                >
                  {lab.name}
                </AppText>
                <AppText
                  variant="caption"
                  color={selected ? Colors.textWhiteMuted : Colors.textMuted}
                >
                  {count} {memberKind === 'STUDENT' ? 'Praktikan' : 'Asprak'}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </Card>

      {/* Langkah 2: Pilih Anggota */}
      <Card variant="default" padding="md" style={styles.stepCard}>
        <View style={styles.stepHeaderRow}>
          <AppText variant="caption" weight="bold" color={Colors.textMuted}>
            2. PILIH {memberKind === 'STUDENT' ? 'PRAKTIKAN' : 'ASLAB / ASPRAK'} DI{' '}
            {(sourceLab?.name || '').toUpperCase()}
          </AppText>
          <Badge label={`${memberIdsInSource.length} Terdaftar`} variant="primary" size="sm" />
        </View>

        <View style={styles.searchBox}>
          <Icon name="search-outline" size={16} color={Colors.textMuted} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder={
              memberKind === 'STUDENT'
                ? 'Cari nama atau NIM praktikan...'
                : 'Cari nama atau kode asprak...'
            }
            placeholderTextColor={Colors.textLight}
            style={styles.searchInput}
          />
        </View>

        {resolvedMembers.length === 0 ? (
          <View style={styles.emptyMemberBox}>
            <AppText variant="caption" color={Colors.textMuted}>
              Belum ada {memberKind === 'STUDENT' ? 'praktikan' : 'aslab/asprak'} terdaftar di{' '}
              {sourceLab?.name || 'lab ini'}. Tambahkan terlebih dahulu melalui tab Bulk Insert.
            </AppText>
          </View>
        ) : (
          <View style={styles.memberList}>
            {resolvedMembers.map((member) => {
              const selected = member.uid === selectedMemberId;
              return (
                <Pressable
                  key={member.uid}
                  onPress={() => setSelectedMemberId(member.uid)}
                  style={[
                    styles.memberRow,
                    selected && styles.memberRowSelected,
                  ]}
                >
                  <View style={styles.memberAvatar}>
                    <Icon
                      name={selected ? 'checkmark-circle' : 'person-outline'}
                      size={18}
                      color={selected ? Colors.primary : Colors.textSecondary}
                    />
                  </View>
                  <View style={styles.flexText}>
                    <AppText variant="bodySm" weight="bold">
                      {member.name}
                    </AppText>
                    <AppText variant="caption" color={Colors.textMuted}>
                      {memberKind === 'STUDENT' ? 'NIM' : 'Kode'}: {member.identifier}
                      {member.email ? ` • ${member.email}` : ''}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>

      {/* Langkah 3: Pilih Lab Tujuan */}
      <Card variant="default" padding="md" style={styles.stepCard}>
        <AppText variant="caption" weight="bold" color={Colors.textMuted}>
          3. PILIH LABORATORIUM TUJUAN
        </AppText>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.labChipsRow}
        >
          {labs
            .filter((l) => l.id !== effectiveFromLabId)
            .map((lab) => {
              const selected = lab.id === effectiveToLabId;
              return (
                <Pressable
                  key={lab.id}
                  onPress={() => setToLabId(lab.id)}
                  style={[styles.labChip, selected && styles.labChipTargetSelected]}
                >
                  <AppText
                    variant="bodySm"
                    weight="bold"
                    color={selected ? Colors.textWhite : Colors.text}
                  >
                    {lab.name}
                  </AppText>
                  <AppText
                    variant="caption"
                    color={selected ? Colors.textWhiteMuted : Colors.textMuted}
                  >
                    {lab.courseName || lab.building}
                  </AppText>
                </Pressable>
              );
            })}
        </ScrollView>
      </Card>

      <CustomButton
        title={
          transferring
            ? 'Memindahkan...'
            : `Pindahkan ke ${targetLab?.name || 'Lab Tujuan'}`
        }
        variant="primary"
        size="lg"
        loading={transferring}
        disabled={!selectedMemberId || !effectiveToLabId || transferring}
        icon={<Icon name="swap-horizontal" size={20} color={Colors.textWhite} />}
        onPress={handleTransfer}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm,
  },
  modeBtnActive: {
    backgroundColor: Colors.primary,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  flexText: {
    flex: 1,
  },
  stepCard: {
    gap: Spacing.sm,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  labChipsRow: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  labChip: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    minWidth: 110,
    gap: 2,
  },
  labChipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  labChipTargetSelected: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 2,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
    paddingVertical: 0,
  },
  emptyMemberBox: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
  },
  memberList: {
    gap: Spacing.xs,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  memberRowSelected: {
    backgroundColor: Colors.primaryBg,
    borderColor: Colors.primary,
  },
  memberAvatar: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
