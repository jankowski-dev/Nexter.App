import type { BotSummary } from '@nexter/contracts';
import { useConfirm } from '@/lib/confirm';
import { BotDetailDrawer } from '../bot-detail-drawer';

export function BotDetailSection({
  botId,
  open,
  onClose,
  onEdit,
  onDuplicate,
  onStart,
  onStop,
  onClosePositions,
  onArchive,
  busy,
}: {
  botId: string | null;
  open: boolean;
  onClose: () => void;
  onEdit: (bot: BotSummary) => void;
  onDuplicate: (bot: BotSummary) => void;
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onClosePositions: (id: string) => void;
  onArchive: (id: string) => void;
  busy: boolean;
}) {
  const confirm = useConfirm();

  return (
    <BotDetailDrawer
      botId={botId}
      open={open}
      onClose={onClose}
      onEdit={onEdit}
      onDuplicate={onDuplicate}
      onStart={onStart}
      onStop={onStop}
      onClosePositions={async (id) => {
        if (
          await confirm({
            title: 'Закрыть все позиции?',
            description:
              'Позиции будут закрыты по текущим котировкам. Бот остановится, сделки сохранятся.',
            confirmLabel: 'Закрыть позиции',
            variant: 'danger',
          })
        ) {
          onClosePositions(id);
        }
      }}
      onArchive={async (id) => {
        if (
          await confirm({
            title: 'Удалить робота?',
            description:
              'Бот будет удалён вместе с историей сделок, событий и телеметрией. Восстановить его нельзя.',
            confirmLabel: 'Удалить',
            variant: 'danger',
          })
        ) {
          onArchive(id);
        }
      }}
      busy={busy}
    />
  );
}
