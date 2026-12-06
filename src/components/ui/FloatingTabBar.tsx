import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
import { useAcademicPeriod } from '@/store/academicPeriod';

export type FloatingTabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0] & {
  leftAccessory?: React.ReactNode;
  rightAccessory?: React.ReactNode;
  leftAccessoryLabel?: string;
  rightAccessoryLabel?: string;
};

function FloatingTooltip({ label }: { label: string }) {
  return (
    <View pointerEvents="none" style={styles.tooltipContainer}>
      <View style={styles.tooltipBubble}>
        <AppText
          variant="caption"
          weight="semibold"
          color={Colors.textWhite}
          numberOfLines={1}
          style={styles.tooltipText}
        >
          {label}
        </AppText>
      </View>
      <View style={styles.tooltipArrow} />
    </View>
  );
}

/**
 * Compact Frosted-Glass Floating Pill Navbar with optional coordinated side accessories.
 * Menampilkan judul mengambang (tooltip) di atas tombol saat hover, fokus, atau tahan tekan sebelum menu dipilih.
 */
export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  leftAccessory,
  rightAccessory,
  leftAccessoryLabel,
  rightAccessoryLabel,
}: FloatingTabBarProps) {
  const insets = useSafeAreaInsets();
  const { periodTheme } = useAcademicPeriod();
  const bottomOffset = Math.max(insets.bottom, Spacing.md);
  const [activeTooltipKey, setActiveTooltipKey] = useState<string | null>(null);
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const suppressNextPressRef = useRef<string | null>(null);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.()
      .then((enabled) => {
        if (mounted) setReduceTransparency(Boolean(enabled));
      })
      .catch(() => {});

    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceTransparencyChanged',
      (enabled: boolean) => {
        setReduceTransparency(Boolean(enabled));
      }
    );

    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  const showTooltip = (key: string) => {
    setActiveTooltipKey(key);
  };

  const hideTooltip = (key: string) => {
    setActiveTooltipKey((current) => (current === key ? null : current));
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: bottomOffset }]}
    >
      <View pointerEvents="box-none" style={styles.barRow}>
        {leftAccessory ? (
          <View
            style={[
              styles.sideSlot,
              activeTooltipKey === '__left__' && styles.slotRaised,
            ]}
            onPointerEnter={
              leftAccessoryLabel ? () => showTooltip('__left__') : undefined
            }
            onPointerLeave={
              leftAccessoryLabel ? () => hideTooltip('__left__') : undefined
            }
          >
            {leftAccessoryLabel && activeTooltipKey === '__left__' ? (
              <FloatingTooltip label={leftAccessoryLabel} />
            ) : null}
            {leftAccessory}
          </View>
        ) : null}

        <View style={styles.shadowContainer}>
          {!reduceTransparency ? (
            <View pointerEvents="none" style={styles.blurBackdrop}>
              <BlurView intensity={70} tint="light" style={styles.blurFill} />
            </View>
          ) : null}
          <View
            style={[
              styles.pillInner,
              reduceTransparency && styles.pillInnerSolid,
            ]}
          >
            {state.routes.map((route, index) => {
              const { options } = descriptors[route.key];
              const focused = state.index === index;
              const menuTitle =
                options.title ?? options.tabBarAccessibilityLabel ?? route.name;
              const isTooltipVisible = activeTooltipKey === route.key;

              const onPress = () => {
                if (suppressNextPressRef.current === route.key) {
                  suppressNextPressRef.current = null;
                  return;
                }

                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });

                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              };

              const onLongPress = () => {
                suppressNextPressRef.current = route.key;
                showTooltip(route.key);
              };

              const onPressOut = () => {
                hideTooltip(route.key);
                if (suppressNextPressRef.current === route.key) {
                  setTimeout(() => {
                    if (suppressNextPressRef.current === route.key) {
                      suppressNextPressRef.current = null;
                    }
                  }, 60);
                }
              };

              const iconColor = focused
                ? Colors.tabBarActiveTint
                : Colors.tabBarInactiveTint;

              return (
                <View
                  key={route.key}
                  style={[styles.itemSlot, isTooltipVisible && styles.slotRaised]}
                >
                  {isTooltipVisible ? <FloatingTooltip label={menuTitle} /> : null}
                  <Pressable
                    hitSlop={4}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: focused }}
                    accessibilityLabel={
                      options.tabBarAccessibilityLabel ??
                      options.title ??
                      route.name
                    }
                    onHoverIn={() => showTooltip(route.key)}
                    onHoverOut={() => hideTooltip(route.key)}
                    onFocus={() => showTooltip(route.key)}
                    onBlur={() => hideTooltip(route.key)}
                    onLongPress={onLongPress}
                    delayLongPress={220}
                    onPressOut={onPressOut}
                    onPress={onPress}
                    style={({ pressed }) => [
                      styles.circle,
                      focused
                        ? [
                            styles.circleActive,
                            { backgroundColor: periodTheme.accentColor },
                          ]
                        : reduceTransparency
                        ? styles.circleInactiveSolid
                        : styles.circleInactive,
                      pressed && styles.circlePressed,
                    ]}
                  >
                    {options.tabBarIcon?.({
                      focused,
                      color: iconColor,
                      size: 21,
                    })}
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>

        {rightAccessory ? (
          <View
            style={[
              styles.sideSlot,
              activeTooltipKey === '__right__' && styles.slotRaised,
            ]}
            onPointerEnter={
              rightAccessoryLabel ? () => showTooltip('__right__') : undefined
            }
            onPointerLeave={
              rightAccessoryLabel ? () => hideTooltip('__right__') : undefined
            }
          >
            {rightAccessoryLabel && activeTooltipKey === '__right__' ? (
              <FloatingTooltip label={rightAccessoryLabel} />
            ) : null}
            {rightAccessory}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm + 4,
  },
  sideSlot: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  itemSlot: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  slotRaised: {
    zIndex: 30,
  },
  tooltipContainer: {
    position: 'absolute',
    bottom: 54,
    left: -70,
    right: -70,
    alignItems: 'center',
    zIndex: 40,
    elevation: 10,
  },
  tooltipBubble: {
    backgroundColor: Colors.midnight,
    borderWidth: 1,
    borderColor: Colors.midnightBorder,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
    ...Shadows.floatingNav,
  },
  tooltipText: {
    letterSpacing: 0.1,
  },
  tooltipArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: Colors.midnight,
  },
  shadowContainer: {
    position: 'relative',
    borderRadius: Radius.full,
    ...Shadows.floatingNav,
  },
  blurBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  blurFill: {
    flex: 1,
  },
  pillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.tabBarBg,
    borderRadius: Radius.full,
    padding: 5,
    gap: 6,
    borderWidth: 1.2,
    borderColor: Colors.tabBarBorder,
  },
  pillInnerSolid: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  circleActive: {
    backgroundColor: Colors.tabBarActiveBg,
    borderColor: Colors.glassActiveBorder,
  },
  circleInactive: {
    backgroundColor: Colors.tabBarInactiveBg,
    borderColor: Colors.glassBorder,
  },
  circleInactiveSolid: {
    backgroundColor: Colors.surfaceSecondary,
    borderColor: Colors.border,
  },
  circlePressed: {
    opacity: 0.85,
    transform: [{ scale: 0.94 }],
  },
});
