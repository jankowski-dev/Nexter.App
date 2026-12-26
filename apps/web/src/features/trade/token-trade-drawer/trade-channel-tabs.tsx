import { SegmentedControl } from '@/components/ui/segmented-control';

export function TradeChannelTabs({
  value,
  onChange,
  disabled,
  onchainConfigured,
  onchainReason,
}: {
  value: 'onchain' | 'manual';
  onChange: (value: 'onchain' | 'manual') => void;
  disabled: boolean;
  onchainConfigured: boolean;
  onchainReason: string | null;
}) {
  return (
    <SegmentedControl
      value={value}
      onChange={onChange}
      ariaLabel="Способ сделки"
      role="tablist"
      stretch
      options={[
        {
          value: 'onchain',
          label: 'Ончейн',
          disabled,
          title: onchainConfigured
            ? undefined
            : (onchainReason ?? 'On-chain исполнение недоступно'),
        },
        { value: 'manual', label: 'Вручную', disabled },
      ]}
    />
  );
}
