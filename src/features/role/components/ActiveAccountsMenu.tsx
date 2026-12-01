import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
import {
  AuthUser,
  getKnownPasswordForEmail,
  subscribeAllUsers,
} from '@/services/auth';
import { UserRole } from '@/types/attendance';

type RoleFilter = 'ALL' | 'ASLAB' | 'ASSISTANT' | 'STUDENT';

const ROLE_FILTERS: { key: RoleFilter; label: string }[] = [
  { key: 'ALL', label: 'Semua' },
  { key: 'ASLAB', label: 'Aslab' },
  { key: 'ASSISTANT', label: 'Asprak' },
  { key: 'STUDENT', label: 'Praktikan' },
];

const ROLE_BADGE_MAP: Record<UserRole, { label: string; variant: BadgeVariant }> = {
  ADMIN: { label: 'Aslab', variant: 'primary' },
  ASLAB: { label: 'Aslab', variant: 'primary' },
  ASSISTANT: { label: 'Asprak', variant: 'waiting' },
  STUDENT: { label: 'Praktikan', variant: 'open' },
};

export interface SelectedActiveAccount {
  email: string;
  password: string | null;
}

export interface ActiveAccountsMenuProps {
  onSelectAccount: (account: SelectedActiveAccount) => void;
}

/**
 * Menu mengambang di kiri bawah halaman login untuk menampilkan akun aktif
 * beserta email dan kata sandi, serta mengisi form login dengan satu ketukan.
 */
export function ActiveAccountsMenu({
  onSelectAccount,
}: ActiveAccountsMenuProps) {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');

  useEffect(() => {
    const unsubscribe = subscribeAllUsers((allUsers) => {
      setUsers(allUsers);
    });
    return unsubscribe;
  }, []);

  const activeAccounts = useMemo(
    () =>
      users.filter(
        (user) => !user.approvalStatus || user.approvalStatus === 'APPROVED'
      ),
    [users]
  );

  const filteredAccounts = useMemo(() => {
    if (roleFilter === 'ALL') return activeAccounts;
    if (roleFilter === 'ASLAB') {
      return activeAccounts.filter(
        (u) => u.role === 'ASLAB' || u.role === 'ADMIN'
      );
    }
    return activeAccounts.filter((u) => u.role === roleFilter);
  }, [activeAccounts, roleFilter]);

  const bottomOffset = Math.max(insets.bottom, Spacing.md);

  return (
    <>
      {/* Tombol Menu Mengambang di Kiri Bawah */}
      <Pressable
        onPress={() => setVisible(true)}
        accessibilityRole="button"
        accessibilityLabel="Buka daftar akun aktif beserta email dan kata sandi"
        style={({ pressed }) => [
          styles.floatingTrigger,
          { bottom: bottomOffset },
          pressed && styles.floatingTriggerPressed,
        ]}
      >
        <View style={styles.triggerIconWrap}>
          <Icon name="key-outline" size={16} color={Colors.primary} />
        </View>
        <AppText variant="bodySm" weight="semibold" color={Colors.text}>
          Akun Aktif
        </AppText>
        <View style={styles.countBadge}>
          <AppText variant="caption" weight="bold" color={Colors.primary}>
            {activeAccounts.length}
          </AppText>
        </View>
      </Pressable>

      {/* Modal Daftar Akun Aktif */}
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={styles.backdropDismiss}
            onPress={() => setVisible(false)}
            accessibilityLabel="Tutup menu akun aktif"
          />

          <View style={styles.modalCard}>
            {/* Header Modal */}
            <View style={styles.modalHeader}>
              <View style={styles.headerTitleCol}>
                <View style={styles.headerTitleRow}>
                  <Icon
                    name="people-circle-outline"
                    size={22}
                    color={Colors.primary}
                  />
                  <AppText variant="title">Akun Aktif Sistem</AppText>
                </View>
                <AppText variant="caption" color={Colors.textMuted}>
                  Ketuk salah satu akun untuk langsung mengisi email dan kata sandi login.
                </AppText>
              </View>
              <Pressable
                onPress={() => setVisible(false)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Tutup daftar akun aktif"
                style={({ pressed }) => [
                  styles.closeBtn,
                  pressed && styles.closeBtnPressed,
                ]}
              >
                <Icon name="close" size={18} color={Colors.textSecondary} />
              </Pressable>
            </View>

            {/* Filter Peran */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
              style={styles.filterScroll}
            >
              {ROLE_FILTERS.map((item) => {
                const selected = roleFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setRoleFilter(item.key)}
                    style={[
                      styles.filterChip,
                      selected && styles.filterChipActive,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight="semibold"
                      color={selected ? Colors.textWhite : Colors.textSecondary}
                    >
                      {item.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Daftar Akun Aktif */}
            <ScrollView
              style={styles.accountList}
              contentContainerStyle={styles.accountListContent}
              showsVerticalScrollIndicator={false}
            >
              {filteredAccounts.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Icon
                    name="person-remove-outline"
                    size={24}
                    color={Colors.textMuted}
                  />
                  <AppText variant="bodySm" color={Colors.textMuted} align="center">
                    Tidak ada akun aktif pada kategori peran ini.
                  </AppText>
                </View>
              ) : (
                filteredAccounts.map((account) => {
                  const roleMeta = ROLE_BADGE_MAP[account.role];
                  const knownPassword = getKnownPasswordForEmail(account.email);

                  return (
                    <Pressable
                      key={account.uid || account.email}
                      onPress={() => {
                        onSelectAccount({
                          email: account.email,
                          password: knownPassword,
                        });
                        setVisible(false);
                      }}
                      style={({ pressed }) => [
                        styles.accountCard,
                        pressed && styles.accountCardPressed,
                      ]}
                    >
                      <View style={styles.cardTopRow}>
                        <View style={styles.identityCol}>
                          <AppText
                            variant="bodySm"
                            weight="bold"
                            numberOfLines={1}
                          >
                            {account.name}
                          </AppText>
                          <AppText variant="caption" color={Colors.textMuted}>
                            ID: {account.identifier || '-'}
                          </AppText>
                        </View>
                        <Badge
                          label={roleMeta.label}
                          variant={roleMeta.variant}
                          size="sm"
                        />
                      </View>

                      <View style={styles.credentialsBox}>
                        <View style={styles.credentialRow}>
                          <Icon
                            name="mail-outline"
                            size={14}
                            color={Colors.textSecondary}
                          />
                          <AppText
                            variant="caption"
                            color={Colors.textSecondary}
                            style={styles.credentialLabel}
                          >
                            Email:
                          </AppText>
                          <AppText
                            variant="caption"
                            weight="semibold"
                            color={Colors.text}
                            selectable
                            style={styles.credentialValue}
                          >
                            {account.email}
                          </AppText>
                        </View>

                        <View style={styles.credentialRow}>
                          <Icon
                            name="lock-closed-outline"
                            size={14}
                            color={Colors.textSecondary}
                          />
                          <AppText
                            variant="caption"
                            color={Colors.textSecondary}
                            style={styles.credentialLabel}
                          >
                            Sandi:
                          </AppText>
                          <AppText
                            variant="caption"
                            weight={knownPassword ? 'semibold' : 'regular'}
                            color={
                              knownPassword
                                ? Colors.primaryDark
                                : Colors.textMuted
                            }
                            selectable
                            style={styles.credentialValue}
                          >
                            {knownPassword ?? 'Sesuai kata sandi akun'}
                          </AppText>
                        </View>
                      </View>

                      <View style={styles.useRow}>
                        <Icon
                          name="arrow-forward-circle-outline"
                          size={14}
                          color={Colors.primary}
                        />
                        <AppText
                          variant="caption"
                          weight="semibold"
                          color={Colors.primary}
                        >
                          Ketuk untuk isi form login
                        </AppText>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  floatingTrigger: {
    position: 'absolute',
    left: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    backgroundColor: Colors.glassSurfaceStrong,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: Radius.full,
    paddingVertical: Spacing.xs + 3,
    paddingLeft: Spacing.xs + 3,
    paddingRight: Spacing.sm + 4,
    zIndex: 20,
    ...Shadows.floatingNav,
  },
  floatingTriggerPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  triggerIconWrap: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    paddingHorizontal: Spacing.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: Colors.glassOverlay,
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
    ...(Platform.OS === 'web' ? { alignItems: 'flex-start' } : {}),
  },
  backdropDismiss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.midnight,
    opacity: 0.38,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '78%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    ...Shadows.floatingNav,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  headerTitleCol: {
    flex: 1,
    gap: Spacing.xxs,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnPressed: {
    opacity: 0.75,
  },
  filterScroll: {
    flexGrow: 0,
    marginBottom: Spacing.sm,
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
    paddingVertical: Spacing.xxs,
  },
  filterChip: {
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  accountList: {
    flexGrow: 0,
  },
  accountListContent: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  accountCard: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.sm + 4,
    gap: Spacing.xs + 2,
  },
  accountCardPressed: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryBg,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  identityCol: {
    flex: 1,
  },
  credentialsBox: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    gap: Spacing.xs,
  },
  credentialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  credentialLabel: {
    width: 40,
  },
  credentialValue: {
    flex: 1,
  },
  useRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.xs,
  },
});
