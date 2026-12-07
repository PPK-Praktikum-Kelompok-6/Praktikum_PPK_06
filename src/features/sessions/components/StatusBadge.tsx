import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';

import { Badge, BadgeSize, BadgeVariant } from '@/components/ui/Badge';
import { StatusLabel } from '@/constants/theme';
import {
  EffectiveSessionStatus,
  getEffectiveSessionStatus,
} from '@/store/rules';

export interface StatusBadgeProps {
  status: EffectiveSessionStatus;
  sessionDate?: string;
  attended?: boolean;
  size?: BadgeSize;
  style?: StyleProp<ViewStyle>;
}

export function StatusBadge({
  status,
  sessionDate,
  attended = false,
  size = 'md',
  style,
}: StatusBadgeProps) {
  if (attended) {
    return (
      <Badge
        label={StatusLabel.attended}
        variant="attended"
        size={size}
        showDot
        style={style}
      />
    );
  }

  const effectiveStatus: EffectiveSessionStatus =
    status === 'MISSED'
      ? 'MISSED'
      : sessionDate
      ? getEffectiveSessionStatus({ status, date: sessionDate })
      : status;

  let label: string = StatusLabel.waiting;
  let variant: BadgeVariant = 'waiting';
  let showDot = true;

  switch (effectiveStatus) {
    case 'OPEN':
      label = StatusLabel.open;
      variant = 'open';
      showDot = true;
      break;
    case 'MISSED':
      label = StatusLabel.missed;
      variant = 'danger';
      showDot = true;
      break;
    case 'CLOSED':
      label = StatusLabel.closed;
      variant = 'closed';
      showDot = false;
      break;
    case 'NOT_STARTED':
    default:
      label = StatusLabel.waiting;
      variant = 'waiting';
      showDot = true;
      break;
  }

  return (
    <Badge
      label={label}
      variant={variant}
      size={size}
      showDot={showDot}
      style={style}
    />
  );
}
