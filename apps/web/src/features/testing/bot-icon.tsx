import { StrategyIcon } from '@/components/strategy-icon';

export function BotIcon({
  strategyIcon,
  className = 'h-10 w-10',
  tone = 'neutral',
}: {
  strategyIcon: string;
  className?: string;
  tone?: 'positive' | 'negative' | 'neutral';
}) {
  return <StrategyIcon icon={strategyIcon} className={className} tone={tone} />;
}
