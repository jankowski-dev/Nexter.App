import { StrategyIcon } from './strategy-icon';

export function BotIcon({
  icon,
  strategyIcon,
  className = 'h-10 w-10',
  alt = '',
  tone = 'neutral',
}: {
  icon: string | null | undefined;
  strategyIcon: string;
  className?: string;
  alt?: string;
  tone?: 'positive' | 'negative' | 'neutral';
}) {
  const toneClass =
    tone === 'positive'
      ? 'border-positive bg-positive-soft'
      : tone === 'negative'
        ? 'border-negative bg-negative-soft'
        : 'border-zinc-300 bg-zinc-50';
  if (icon && /^data:image\/(png|jpeg|webp);base64,/.test(icon)) {
    return (
      <img
        src={icon}
        alt={alt}
        className={`${className} shrink-0 rounded-xl border object-cover ${toneClass}`}
      />
    );
  }

  return <StrategyIcon icon={strategyIcon} className={className} tone={tone} />;
}
