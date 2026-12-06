import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Icon, IconName } from '@/components/ui/Icon';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';

export interface PickerOption {
  value: string;
  label: string;
  subtitle?: string;
  badgeText?: string;
  badgeVariant?: BadgeVariant;
}

export interface SearchablePickerProps {
  label?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  modalTitle?: string;
  value: string;
  options: PickerOption[];
  onSelect: (value: string) => void;
  searchable?: boolean;
  presentation?: 'sheet' | 'inline';
  variant?: 'field' | 'pill';
  active?: boolean;
  iconName?: IconName;
  emptyText?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pemilih dropdown yang dapat dicari (mode bottom-sheet atau panel inline).
 * Gunakan `presentation="inline"` saat berada di dalam `<Modal>` agar tidak memicu nested modal di iOS.
 */
export function SearchablePicker({
  label,
  placeholder = 'Pilih opsi...',
  searchPlaceholder = 'Cari opsi...',
  modalTitle,
  value,
  options,
  onSelect,
  searchable,
  presentation = 'sheet',
  variant = 'field',
  active = false,
  iconName,
  emptyText = 'Tidak ada opsi yang sesuai dengan pencarian.',
  disabled = false,
  style,
}: SearchablePickerProps) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const shouldShowSearch = searchable ?? options.length > 5;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const text = `${opt.label} ${opt.subtitle || ''} ${opt.badgeText || ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [options, query]);

  const handleClose = () => {
    setOpen(false);
    setQuery('');
  };

  const handlePick = (nextValue: string) => {
    onSelect(nextValue);
    handleClose();
  };

  const displayLabel = selectedOption ? selectedOption.label : placeholder;
  const isPlaceholder = !selectedOption;

  const renderOptionRow = (item: PickerOption, isLast: boolean) => {
    const isSelected = item.value === value;
    return (
      <Pressable
        key={item.value}
        onPress={() => handlePick(item.value)}
        accessibilityRole="button"
        accessibilityLabel={item.subtitle ? `${item.label}, ${item.subtitle}` : item.label}
        accessibilityState={{ selected: isSelected }}
        style={({ pressed }) => [
          styles.optionRow,
          isSelected && styles.optionRowSelected,
          isLast && styles.optionRowLast,
          pressed && styles.optionRowPressed,
        ]}
      >
        <View style={styles.optionTextCol}>
          <AppText
            variant="bodySm"
            weight={isSelected ? 'bold' : 'semibold'}
            color={isSelected ? Colors.primaryDark : Colors.text}
          >
            {item.label}
          </AppText>
          {item.subtitle ? (
            <AppText variant="caption" color={Colors.textMuted} numberOfLines={2}>
              {item.subtitle}
            </AppText>
          ) : null}
        </View>
        <View style={styles.optionRightCol}>
          {item.badgeText ? (
            <Badge
              label={item.badgeText}
              variant={item.badgeVariant ?? 'primary'}
              size="sm"
            />
          ) : null}
          {isSelected ? (
            <Icon name="checkmark-circle" size={20} color={Colors.primary} />
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, style]}>
      {label ? (
        <AppText variant="caption" weight="bold" color={Colors.textMuted} style={styles.label}>
          {label}
        </AppText>
      ) : null}

      <Pressable
        disabled={disabled}
        onPress={() => {
          if (presentation === 'inline') {
            setOpen((prev) => {
              if (prev) setQuery('');
              return !prev;
            });
          } else {
            setOpen(true);
          }
        }}
        accessibilityRole="button"
        accessibilityLabel={modalTitle || label || placeholder}
        accessibilityState={{ expanded: open, disabled }}
        style={({ pressed }) => [
          variant === 'pill' ? styles.pillTrigger : styles.fieldTrigger,
          variant === 'pill' && active && styles.pillTriggerActive,
          variant === 'field' && open && styles.fieldTriggerFocused,
          disabled && styles.triggerDisabled,
          pressed && styles.triggerPressed,
        ]}
      >
        {iconName ? (
          <Icon
            name={iconName}
            size={variant === 'pill' ? 14 : 18}
            color={
              variant === 'pill' && active
                ? Colors.primaryDark
                : isPlaceholder
                ? Colors.textMuted
                : Colors.primary
            }
          />
        ) : null}

        <View style={styles.triggerTextCol}>
          <AppText
            variant={variant === 'pill' ? 'caption' : 'bodySm'}
            weight={variant === 'pill' ? (active ? 'bold' : 'semibold') : isPlaceholder ? 'regular' : 'semibold'}
            color={
              variant === 'pill' && active
                ? Colors.primaryDark
                : isPlaceholder
                ? Colors.textLight
                : Colors.text
            }
            numberOfLines={1}
          >
            {displayLabel}
          </AppText>
          {variant === 'field' && selectedOption?.subtitle ? (
            <AppText variant="caption" color={Colors.textMuted} numberOfLines={1}>
              {selectedOption.subtitle}
            </AppText>
          ) : null}
        </View>

        {variant === 'field' && selectedOption?.badgeText ? (
          <Badge
            label={selectedOption.badgeText}
            variant={selectedOption.badgeVariant ?? 'primary'}
            size="sm"
          />
        ) : null}

        <Icon
          name={presentation === 'inline' && open ? 'chevron-up' : 'chevron-down'}
          size={variant === 'pill' ? 14 : 18}
          color={variant === 'pill' && active ? Colors.primaryDark : Colors.textMuted}
        />
      </Pressable>

      {/* Mode Inline Panel (Aman di dalam Modal) */}
      {presentation === 'inline' && open ? (
        <View style={styles.inlinePanel}>
          {shouldShowSearch ? (
            <View style={styles.inlineSearchBox}>
              <Icon name="search-outline" size={16} color={Colors.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={Colors.textLight}
                style={styles.searchInput}
                autoCorrect={false}
              />
              {query.length > 0 ? (
                <Pressable
                  onPress={() => setQuery('')}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Hapus kata kunci pencarian"
                >
                  <Icon name="close-circle" size={16} color={Colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {filteredOptions.length === 0 ? (
            <View style={styles.emptyBox}>
              <AppText variant="caption" color={Colors.textMuted} align="center">
                {emptyText}
              </AppText>
            </View>
          ) : (
            <ScrollView
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.inlineScroll}
            >
              {filteredOptions.map((item, idx) =>
                renderOptionRow(item, idx === filteredOptions.length - 1)
              )}
            </ScrollView>
          )}
        </View>
      ) : null}

      {/* Mode Bottom-Sheet Modal (Untuk layar utama) */}
      {presentation === 'sheet' ? (
        <Modal
          visible={open}
          transparent
          animationType="slide"
          onRequestClose={handleClose}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={styles.modalBackdrop} onPress={handleClose} />
            <View
              style={[
                styles.sheetContainer,
                { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.sm },
              ]}
            >
              <View style={styles.sheetHandle} />

              <View style={styles.sheetHeader}>
                <AppText variant="title" weight="bold" style={styles.sheetTitle}>
                  {modalTitle || label || 'Pilih Opsi'}
                </AppText>
                <Pressable
                  onPress={handleClose}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Tutup pilihan"
                  style={styles.closeBtn}
                >
                  <Icon name="close" size={18} color={Colors.textSecondary} />
                </Pressable>
              </View>

              {shouldShowSearch ? (
                <View style={styles.sheetSearchBox}>
                  <Icon name="search-outline" size={18} color={Colors.textMuted} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder={searchPlaceholder}
                    placeholderTextColor={Colors.textLight}
                    style={styles.searchInput}
                    autoCorrect={false}
                  />
                  {query.length > 0 ? (
                    <Pressable
                      onPress={() => setQuery('')}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Hapus kata kunci pencarian"
                    >
                      <Icon name="close-circle" size={18} color={Colors.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              <FlatList
                data={filteredOptions}
                keyExtractor={(item) => item.value}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.sheetList}
                contentContainerStyle={styles.sheetListContent}
                ListEmptyComponent={
                  <View style={styles.emptyBox}>
                    <Icon name="search-outline" size={24} color={Colors.textMuted} />
                    <AppText variant="caption" color={Colors.textMuted} align="center">
                      {emptyText}
                    </AppText>
                  </View>
                }
                renderItem={({ item, index }) =>
                  renderOptionRow(item, index === filteredOptions.length - 1)
                }
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    marginBottom: -2,
  },
  fieldTrigger: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.xs + 2,
  },
  fieldTriggerFocused: {
    borderColor: Colors.borderFocus,
  },
  pillTrigger: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 6,
  },
  pillTriggerActive: {
    backgroundColor: Colors.primaryBg,
    borderColor: Colors.primary,
  },
  triggerDisabled: {
    opacity: 0.55,
  },
  triggerPressed: {
    opacity: 0.85,
  },
  triggerTextCol: {
    flex: 1,
    gap: 1,
  },
  inlinePanel: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: Radius.md,
    overflow: 'hidden',
    ...Shadows.sm,
  },
  inlineSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
  },
  inlineScroll: {
    maxHeight: 220,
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
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  sheetContainer: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    maxHeight: '78%',
    gap: Spacing.sm,
    ...Shadows.lg,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
    alignSelf: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  sheetTitle: {
    flex: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSearchBox: {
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
    fontSize: 14,
    color: Colors.text,
    paddingVertical: Spacing.xs,
  },
  sheetList: {
    flexGrow: 0,
  },
  sheetListContent: {
    paddingBottom: Spacing.sm,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  optionRowLast: {
    borderBottomWidth: 0,
  },
  optionRowSelected: {
    backgroundColor: Colors.primaryBg,
    borderRadius: Radius.md,
  },
  optionRowPressed: {
    opacity: 0.85,
  },
  optionTextCol: {
    flex: 1,
    gap: 2,
  },
  optionRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  emptyBox: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    gap: Spacing.xs,
  },
});
