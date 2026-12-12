import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MinusCircle,
  RefreshCw,
  WifiOff,
  XCircle,
} from 'lucide-react';

export type StatusTone =
  | 'positive'
  | 'warning'
  | 'negative'
  | 'neutral'
  | 'progress'
  | 'disconnected';

interface StatusIndicatorProps {
  label: string;
  tone: StatusTone;
}

const TONE_MAP: Record<
  StatusTone,
  { text: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  positive: { text: 'text-emerald-700', Icon: CheckCircle2 },
  warning: { text: 'text-amber-700', Icon: AlertTriangle },
  negative: { text: 'text-red-700', Icon: XCircle },
  progress: { text: 'text-amber-700', Icon: Clock },
  neutral: { text: 'text-zinc-500', Icon: MinusCircle },
  disconnected: { text: 'text-zinc-600', Icon: WifiOff },
};

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({ label, tone }) => {
  const { text, Icon } = TONE_MAP[tone];
  const isSpinLike = label === 'Processing' || label === 'Generating';
  const DisplayIcon = isSpinLike ? RefreshCw : Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${text}`}>
      <DisplayIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
