import { Card, CardDescription, CardTitle, CardValue } from '@/components/ui/card';

export function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardTitle>{label}</CardTitle>
      <CardValue className="mt-1 text-xl">{value}</CardValue>
      {hint ? <CardDescription>{hint}</CardDescription> : null}
    </Card>
  );
}
