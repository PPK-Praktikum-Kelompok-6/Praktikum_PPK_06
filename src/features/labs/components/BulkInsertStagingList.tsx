import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { Icon } from '@/components/ui/Icon';
import { Colors, Radius, Spacing } from '@/constants/theme';
import {
  BulkInsertKind,
  BulkRowDecision,
  BulkStagingRow,
  getBulkFieldsMeta,
} from '@/utils/bulkTemplate';

export interface BulkInsertStagingListProps {
  kind: BulkInsertKind;
  rows: BulkStagingRow<Record<string, string>>[];
  saving?: boolean;
  onUpdateRowField: (rowId: string, fieldKey: string, value: string) => void;
  onSetRowDecision: (rowId: string, decision: BulkRowDecision) => void;
  onAcceptAllValid: () => void;
  onDenyAll: () => void;
  onAddBlankRow: () => void;
  onRemoveRow: (rowId: string) => void;
  onSaveAccepted: () => void;
}

const PAGE_SIZE = 20;

export function BulkInsertStagingList({
  kind,
  rows,
  saving = false,
  onUpdateRowField,
  onSetRowDecision,
  onAcceptAllValid,
  onDenyAll,
  onAddBlankRow,
  onRemoveRow,
  onSaveAccepted,
}: BulkInsertStagingListProps) {
  const [page, setPage] = useState(1);
  const fieldsMeta = getBulkFieldsMeta(kind);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(startIndex, startIndex + PAGE_SIZE);

  const acceptedValidCount = rows.filter(
    (r) => r.decision === 'ACCEPTED' && r.missingFields.length === 0
  ).length;
  const deniedCount = rows.filter((r) => r.decision === 'DENIED').length;
  const incompleteCount = rows.filter((r) => r.missingFields.length > 0).length;

  return (
    <View style={styles.container}>
      {/* Ringkasan & Toolbar */}
      <Card variant="flat" padding="md" style={styles.summaryCard}>
        <View style={styles.summaryTopRow}>
          <View>
            <AppText variant="title" weight="bold">
              Pratinjau & Editor Staging ({rows.length} Baris)
            </AppText>
            <AppText variant="caption" color={Colors.textMuted}>
              Periksa, lengkapi field kosong, lalu pilih Terima / Tolak per baris sebelum disimpan.
            </AppText>
          </View>
        </View>

        <View style={styles.badgeRow}>
          <Badge label={`${acceptedValidCount} Disetujui`} variant="open" size="sm" />
          <Badge label={`${deniedCount} Ditolak`} variant="closed" size="sm" />
          {incompleteCount > 0 ? (
            <Badge
              label={`${incompleteCount} Belum Lengkap`}
              variant="danger"
              size="sm"
            />
          ) : null}
        </View>

        <View style={styles.toolbarRow}>
          <Pressable onPress={onAcceptAllValid} style={styles.toolBtnPrimary}>
            <Icon name="checkmark-done-outline" size={14} color={Colors.primaryDark} />
            <AppText variant="caption" weight="semibold" color={Colors.primaryDark}>
              Terima Semua Valid
            </AppText>
          </Pressable>
          <Pressable onPress={onAddBlankRow} style={styles.toolBtn}>
            <Icon name="add-circle-outline" size={14} color={Colors.textSecondary} />
            <AppText variant="caption" weight="semibold" color={Colors.textSecondary}>
              + Baris Baru
            </AppText>
          </Pressable>
          <Pressable onPress={onDenyAll} style={styles.toolBtn}>
            <Icon name="close-circle-outline" size={14} color={Colors.danger} />
            <AppText variant="caption" weight="semibold" color={Colors.danger}>
              Tolak Semua
            </AppText>
          </Pressable>
        </View>
      </Card>

      {/* Kontrol Halaman untuk Data Besar (misal 100 - 1.360 baris) */}
      {totalPages > 1 ? (
        <View style={styles.paginationBar}>
          <Pressable
            disabled={safePage <= 1}
            onPress={() => setPage(Math.max(1, safePage - 1))}
            style={[styles.pageBtn, safePage <= 1 && styles.pageBtnDisabled]}
          >
            <Icon name="chevron-back" size={14} color={Colors.text} />
            <AppText variant="caption" weight="semibold">
              Prev
            </AppText>
          </Pressable>
          <AppText variant="caption" weight="bold" color={Colors.textSecondary}>
            Halaman {safePage} / {totalPages} ({startIndex + 1}–
            {Math.min(startIndex + PAGE_SIZE, rows.length)} dari {rows.length})
          </AppText>
          <Pressable
            disabled={safePage >= totalPages}
            onPress={() => setPage(Math.min(totalPages, safePage + 1))}
            style={[
              styles.pageBtn,
              safePage >= totalPages && styles.pageBtnDisabled,
            ]}
          >
            <AppText variant="caption" weight="semibold">
              Next
            </AppText>
            <Icon name="chevron-forward" size={14} color={Colors.text} />
          </Pressable>
        </View>
      ) : null}

      {/* Interactive Staging ScrollView */}
      <ScrollView
        nestedScrollEnabled
        style={styles.scrollList}
        contentContainerStyle={styles.scrollListContent}
        keyboardShouldPersistTaps="handled"
      >
        {visibleRows.map((row, idx) => {
          const globalRowNum = startIndex + idx + 1;
          const hasMissing = row.missingFields.length > 0;
          const isAccepted = row.decision === 'ACCEPTED';
          const isDenied = row.decision === 'DENIED';

          const statusVariant = isAccepted
            ? 'open'
            : isDenied
            ? 'closed'
            : 'waiting';
          const statusLabel = isAccepted
            ? 'Disetujui'
            : isDenied
            ? 'Ditolak'
            : 'Menunggu';

          return (
            <Card
              key={row.rowId}
              variant="default"
              padding="md"
              style={[
                styles.rowCard,
                isAccepted && styles.rowCardAccepted,
                isDenied && styles.rowCardDenied,
                hasMissing && !isDenied && styles.rowCardIncomplete,
              ]}
            >
              {/* Header Baris */}
              <View style={styles.rowHeader}>
                <View style={styles.rowTitleWrap}>
                  <AppText variant="bodySm" weight="bold">
                    Baris #{globalRowNum}
                  </AppText>
                  <Badge label={statusLabel} variant={statusVariant} size="sm" />
                  {hasMissing ? (
                    <Badge
                      label={`${row.missingFields.length} Field Kosong/Invalid`}
                      variant="danger"
                      size="sm"
                    />
                  ) : null}
                </View>

                <Pressable
                  onPress={() => onRemoveRow(row.rowId)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Hapus baris ${globalRowNum}`}
                >
                  <Icon name="trash-outline" size={18} color={Colors.textMuted} />
                </Pressable>
              </View>

              {/* Editor Field Per Baris */}
              <View style={styles.fieldsStack}>
                {fieldsMeta.map((field) => {
                  const isMissingField = row.missingFields.includes(field.key);
                  return (
                    <View key={field.key} style={styles.fieldGroup}>
                      <View style={styles.fieldLabelRow}>
                        <AppText
                          variant="caption"
                          weight="semibold"
                          color={isMissingField ? Colors.danger : Colors.textSecondary}
                        >
                          {field.label}
                        </AppText>
                        {isMissingField ? (
                          <AppText variant="caption" color={Colors.danger}>
                            Wajib valid
                          </AppText>
                        ) : null}
                      </View>
                      <TextInput
                        value={row.data[field.key] ?? ''}
                        onChangeText={(val) =>
                          onUpdateRowField(row.rowId, field.key, val)
                        }
                        placeholder={field.placeholder}
                        placeholderTextColor={Colors.textLight}
                        keyboardType={field.keyboardType ?? 'default'}
                        autoCapitalize={
                          field.keyboardType === 'email-address' ? 'none' : 'sentences'
                        }
                        style={[
                          styles.input,
                          isMissingField && styles.inputMissing,
                        ]}
                      />
                    </View>
                  );
                })}
              </View>

              {/* Aksi Accept / Deny per baris */}
              <View style={styles.decisionRow}>
                <Pressable
                  onPress={() => onSetRowDecision(row.rowId, 'DENIED')}
                  style={[
                    styles.decisionBtn,
                    isDenied && styles.decisionBtnDeniedActive,
                  ]}
                >
                  <Icon
                    name="close-circle-outline"
                    size={16}
                    color={isDenied ? Colors.textWhite : Colors.danger}
                  />
                  <AppText
                    variant="caption"
                    weight="bold"
                    color={isDenied ? Colors.textWhite : Colors.danger}
                  >
                    Tolak
                  </AppText>
                </Pressable>

                <Pressable
                  onPress={() => {
                    if (hasMissing) return;
                    onSetRowDecision(row.rowId, 'ACCEPTED');
                  }}
                  style={[
                    styles.decisionBtn,
                    isAccepted && styles.decisionBtnAcceptedActive,
                    hasMissing && styles.decisionBtnDisabled,
                  ]}
                >
                  <Icon
                    name="checkmark-circle-outline"
                    size={16}
                    color={
                      hasMissing
                        ? Colors.textMuted
                        : isAccepted
                        ? Colors.textWhite
                        : Colors.success
                    }
                  />
                  <AppText
                    variant="caption"
                    weight="bold"
                    color={
                      hasMissing
                        ? Colors.textMuted
                        : isAccepted
                        ? Colors.textWhite
                        : Colors.success
                    }
                  >
                    {hasMissing ? 'Lengkapi Field Dulu' : 'Terima'}
                  </AppText>
                </Pressable>
              </View>
            </Card>
          );
        })}
      </ScrollView>

      {/* Tombol Simpan ke Firestore */}
      <CustomButton
        title={
          saving
            ? 'Menyimpan ke Firestore...'
            : `Simpan ${acceptedValidCount} Data yang Disetujui`
        }
        variant="primary"
        size="lg"
        loading={saving}
        disabled={acceptedValidCount === 0 || saving}
        icon={<Icon name="cloud-upload-outline" size={20} color={Colors.textWhite} />}
        onPress={onSaveAccepted}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
  summaryCard: {
    gap: Spacing.sm,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    paddingTop: Spacing.xxs,
  },
  toolBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  scrollList: {
    maxHeight: 460,
  },
  paginationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pageBtnDisabled: {
    opacity: 0.45,
  },
  scrollListContent: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  rowCard: {
    gap: Spacing.sm,
    borderWidth: 1.5,
  },
  rowCardAccepted: {
    borderColor: Colors.successBorder,
  },
  rowCardDenied: {
    borderColor: Colors.border,
    opacity: 0.72,
  },
  rowCardIncomplete: {
    borderColor: Colors.dangerBorder,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  rowTitleWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.xs,
    flex: 1,
  },
  fieldsStack: {
    gap: Spacing.xs + 2,
  },
  fieldGroup: {
    gap: 3,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  input: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 2,
    color: Colors.text,
    fontSize: 13,
  },
  inputMissing: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  decisionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: Spacing.xxs,
  },
  decisionBtn: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    paddingHorizontal: Spacing.sm,
  },
  decisionBtnAcceptedActive: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  decisionBtnDeniedActive: {
    backgroundColor: Colors.danger,
    borderColor: Colors.danger,
  },
  decisionBtnDisabled: {
    backgroundColor: Colors.surfaceSecondary,
    borderColor: Colors.border,
    opacity: 0.75,
  },
});
