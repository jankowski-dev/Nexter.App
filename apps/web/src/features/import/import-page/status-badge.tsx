import { STATUS_LABELS, STATUS_STYLES } from './helpers';

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        STATUS_STYLES[status] ?? STATUS_STYLES.failed
      }`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
