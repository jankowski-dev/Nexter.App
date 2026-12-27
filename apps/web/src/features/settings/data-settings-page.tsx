import { Button } from '@/components/ui/button';
import { useSignalDesign } from '@/lib/design';
import { Link } from '@tanstack/react-router';
import { SettingsCard, SettingsPageShell } from './settings-form';
import { SetRow, SignalNote } from './signal-settings-ui';

export function DataSettingsPage() {
  const signal = useSignalDesign();

  if (signal) {
    return (
      <>
        <h2>Данные</h2>
        <p>Счета, справочники и импорт истории.</p>
        <SetRow noBorder title="Справочники" desc="Счета, категории и импорт истории из Notion.">
          <Link to="/settings/accounts" className="fa-btn sm">
            Счета
          </Link>
          <Link to="/import" className="fa-btn sm">
            Импорт Notion
          </Link>
          <Link to="/settings/export" className="fa-btn sm">
            Экспорт CSV/JSON
          </Link>
        </SetRow>
        <SetRow
          title="Экспорт"
          desc="Выгрузки транзакций, позиций и сделок перенесены в отдельный раздел «Экспорт»: CSV для таблиц и JSON для полного набора полей."
        >
          <Link to="/settings/export" className="fa-btn sm">
            Открыть экспорт
          </Link>
        </SetRow>
        <div style={{ marginTop: 8 }}>
          <SignalNote>
            Импорт выполняется в отдельном разделе с предпросмотром и откатом. Экспорт доступен в
            CSV и JSON.
          </SignalNote>
        </div>
      </>
    );
  }

  return (
    <SettingsPageShell title="Данные" description="Счета, справочники и импорт истории.">
      <SettingsCard title="Справочники">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" asChild>
            <Link to="/settings/accounts">Счета</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link to="/import">Импорт Notion</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link to="/settings/export">Экспорт CSV/JSON</Link>
          </Button>
        </div>
      </SettingsCard>
      <SettingsCard title="Экспорт">
        <p className="text-sm text-zinc-600">
          Выгрузки транзакций, позиций и сделок перенесены в отдельный раздел «Экспорт»: CSV для
          таблиц и JSON для полного набора полей.
        </p>
        <Button variant="secondary" asChild>
          <Link to="/settings/export">Открыть экспорт</Link>
        </Button>
      </SettingsCard>
    </SettingsPageShell>
  );
}
