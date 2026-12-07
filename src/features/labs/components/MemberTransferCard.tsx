import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { SearchablePicker } from '@/components/ui/SearchablePicker';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { AuthUser } from '@/services/auth';
import {
  transferAssistantBetweenClasses,
  transferStudentBetweenClasses,
} from '@/services/labs';
import { PracticalClass } from '@/types/attendance';
import { LabLocation } from '@/types/lab';

export type TransferMemberKind = 'STUDENT' | 'ASSISTANT';

export interface MemberTransferCardProps {
  classes: PracticalClass[];
  labs: LabLocation[];
  users: AuthUser[];
  currentUserName?: string;
  onTransferComplete?: (message: string) => void;
  onTransferError?: (message: string) => void;
}

function getClassAssistantIds(cls?: PracticalClass): string[] {
  if (!cls) return [];
  const list = [
    ...(cls.assistantIds ?? []),
    ...(cls.assistantId ? [cls.assistantId] : []),
  ].filter((id) => Boolean(id && id.trim()));
  return Array.from(new Set(list));
}

export function MemberTransferCard({
  classes,
  labs,
  users,
  currentUserName,
  onTransferComplete,
  onTransferError,
}: MemberTransferCardProps) {
  const [memberKind, setMemberKind] = useState<TransferMemberKind>('STUDENT');
  const [fromClassId, setFromClassId] = useState<string>('');
  const [toClassId, setToClassId] = useState<string>('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [searchText, setSearchText] = useState('');
  const [transferring, setTransferring] = useState(false);

  const effectiveFromClassId = useMemo(() => {
    if (fromClassId && classes.some((c) => c.id === fromClassId)) {
      return fromClassId;
    }
    const firstWithMembers = classes.find((c) =>
      memberKind === 'STUDENT'
        ? (c.studentIds ?? []).length > 0
        : getClassAssistantIds(c).length > 0
    );
    return firstWithMembers?.id || classes[0]?.id || '';
  }, [fromClassId, classes, memberKind]);

  const sourceClass = classes.find((c) => c.id === effectiveFromClassId);

  const targetClassOptions = useMemo(() => {
    const others = classes.filter((c) => c.id !== effectiveFromClassId);
    const sourceCourse = (sourceClass?.courseName || '').toLowerCase();
    return [...others].sort((a, b) => {
      const aSame = (a.courseName || '').toLowerCase() === sourceCourse ? 0 : 1;
      const bSame = (b.courseName || '').toLowerCase() === sourceCourse ? 0 : 1;
      if (aSame !== bSame) return aSame - bSame;
      const courseCmp = (a.courseName || '').localeCompare(b.courseName || '');
      if (courseCmp !== 0) return courseCmp;
      return a.classCode.localeCompare(b.classCode);
    });
  }, [classes, effectiveFromClassId, sourceClass?.courseName]);

  const effectiveToClassId = useMemo(() => {
    if (
      toClassId &&
      toClassId !== effectiveFromClassId &&
      classes.some((c) => c.id === toClassId)
    ) {
      return toClassId;
    }
    return targetClassOptions[0]?.id || '';
  }, [toClassId, effectiveFromClassId, classes, targetClassOptions]);

  const targetClass = classes.find((c) => c.id === effectiveToClassId);

  const memberIdsInSource = useMemo(() => {
    if (!sourceClass) return [];
    return memberKind === 'STUDENT'
      ? sourceClass.studentIds ?? []
      : getClassAssistantIds(sourceClass);
  }, [sourceClass, memberKind]);

  const resolvedMembers = useMemo(() => {
    const queryLower = searchText.trim().toLowerCase();
    return memberIdsInSource
      .map((id, idx) => {
        const matched = users.find((u) => u.uid === id);
        const fallbackName =
          memberKind === 'ASSISTANT'
            ? sourceClass?.assistantNames?.[idx] || sourceClass?.assistantName
            : undefined;
        return {
          uid: id,
          name: matched?.name || fallbackName || id,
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
  }, [memberIdsInSource, users, searchText, memberKind, sourceClass]);

  const activeMember = resolvedMembers.find((m) => m.uid === selectedMemberId);

  const handleKindChange = (kind: TransferMemberKind) => {
    setMemberKind(kind);
    setSelectedMemberId('');
    setSearchText('');
  };

  const handleTransfer = async () => {
    if (!sourceClass || !targetClass || !selectedMemberId) {
      onTransferError?.(
        'Pilih kelas asal, anggota yang dipindahkan, dan kelas tujuan.'
      );
      return;
    }

    setTransferring(true);
    try {
      if (memberKind === 'STUDENT') {
        await transferStudentBetweenClasses({
          studentId: selectedMemberId,
          fromClass: sourceClass,
          toClass: targetClass,
          allClasses: classes,
          labs,
          updatedBy: currentUserName,
        });
      } else {
        await transferAssistantBetweenClasses({
          assistantId: selectedMemberId,
          assistantName: activeMember?.name || selectedMemberId,
          fromClass: sourceClass,
          toClass: targetClass,
          allClasses: classes,
          labs,
          updatedBy: currentUserName,
        });
      }

      const roleLabel = memberKind === 'STUDENT' ? 'Praktikan' : 'Aslab/Asprak';
      const memberLabel = activeMember?.name || selectedMemberId;
      setSelectedMemberId('');
      onTransferComplete?.(
        `${roleLabel} "${memberLabel}" berhasil dipindahkan dari ${sourceClass.courseName} (${sourceClass.classCode}) • ${sourceClass.room || 'Lab'} ke ${targetClass.courseName} (${targetClass.classCode}) • ${targetClass.room || 'Lab'} tanpa mengubah jadwal sesi.`
      );
    } catch (err: any) {
      onTransferError?.(err?.message || 'Gagal memindahkan anggota kelas.');
    } finally {
      setTransferring(false);
    }
  };

  if (classes.length < 2) {
    return (
      <EmptyState
        title="Minimal 2 Kelas Praktikum"
        message="Tambahkan minimal 2 kelas praktikum agar dapat memindahkan praktikan atau aslab/asprak antar kelas dengan jelas."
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
          Perpindahan anggota memindahkan keanggotaan antar kelas praktikum (beserta penyesuaian laboratorium ruangan) tanpa memindahkan jadwal sesi.
        </AppText>
      </Card>

      {/* Langkah 1: Pilih Kelas Asal */}
      <Card variant="default" padding="md" style={styles.stepCard}>
        <SearchablePicker
          label="1. PILIH KELAS ASAL"
          modalTitle="Pilih Kelas Praktikum Asal"
          placeholder="Pilih kelas asal..."
          searchPlaceholder="Cari mata kuliah, kode kelas, atau ruangan lab..."
          value={effectiveFromClassId}
          options={classes.map((cls) => {
            const count =
              memberKind === 'STUDENT'
                ? (cls.studentIds ?? []).length
                : getClassAssistantIds(cls).length;
            return {
              value: cls.id,
              label: `${cls.courseName || 'Kelas'} (${cls.classCode})`,
              subtitle: `Ruang: ${cls.room || 'Lab'} • ${count} ${
                memberKind === 'STUDENT' ? 'Praktikan' : 'Asprak'
              }`,
              badgeText: `${count} ${memberKind === 'STUDENT' ? 'Praktikan' : 'Asprak'}`,
              badgeVariant: count > 0 ? 'primary' : 'closed',
            };
          })}
          onSelect={(classId) => {
            setFromClassId(classId);
            setSelectedMemberId('');
          }}
        />
      </Card>

      {/* Langkah 2: Pilih Anggota */}
      <Card variant="default" padding="md" style={styles.stepCard}>
        <View style={styles.stepHeaderRow}>
          <AppText variant="caption" weight="bold" color={Colors.textMuted}>
            2. PILIH {memberKind === 'STUDENT' ? 'PRAKTIKAN' : 'ASLAB / ASPRAK'} DI{' '}
            {`${sourceClass?.courseName || ''} (${sourceClass?.classCode || ''})`.trim().toUpperCase()}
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
              {sourceClass
                ? `${sourceClass.courseName} (${sourceClass.classCode})`
                : 'kelas ini'}
              . Tambahkan terlebih dahulu melalui tab Bulk Insert atau Lab & Kelas.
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

      {/* Langkah 3: Pilih Kelas Tujuan */}
      <Card variant="default" padding="md" style={styles.stepCard}>
        <SearchablePicker
          label="3. PILIH KELAS TUJUAN"
          modalTitle="Pilih Kelas Praktikum Tujuan"
          placeholder="Pilih kelas tujuan..."
          searchPlaceholder="Cari mata kuliah, kode kelas, atau ruangan lab..."
          value={effectiveToClassId}
          options={targetClassOptions.map((cls) => {
            const isSameCourse =
              (cls.courseName || '').toLowerCase() ===
              (sourceClass?.courseName || '').toLowerCase();
            return {
              value: cls.id,
              label: `${cls.courseName || 'Kelas'} (${cls.classCode})`,
              subtitle: `Ruang: ${cls.room || 'Lab'}${
                isSameCourse ? ' • Mata Kuliah Sama' : ''
              }`,
              badgeText: cls.room || 'Lab',
              badgeVariant: isSameCourse ? 'open' : 'closed',
            };
          })}
          onSelect={setToClassId}
        />
      </Card>

      <CustomButton
        title={
          transferring
            ? 'Memindahkan...'
            : `Pindahkan ke ${
                targetClass
                  ? `${targetClass.courseName} (${targetClass.classCode})`
                  : 'Kelas Tujuan'
              }`
        }
        variant="primary"
        size="lg"
        loading={transferring}
        disabled={!selectedMemberId || !effectiveToClassId || transferring}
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
